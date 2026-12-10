"""Public trek discovery endpoints (cached with Redis)."""

import hashlib
import json
from datetime import date

from flask import Blueprint, request
from sqlalchemy import func, or_

from constants import Difficulty, Role, TrekStatus
from models import Trek
from services.analytics import public_landing_stats
from services.auth import optional_user
from services.cache import cache
from services.responses import fail, ok, paginated

treks_bp = Blueprint("treks", __name__, url_prefix="/api")
meta_bp = Blueprint("meta", __name__, url_prefix="/api")

SORTS = {
    "date": (Trek.start_date.asc(), Trek.id.asc()),
    "price_asc": (Trek.price.asc(), Trek.id.asc()),
    "price_desc": (Trek.price.desc(), Trek.id.asc()),
    "duration": (Trek.duration_days.asc(), Trek.id.asc()),
    "name": (Trek.name.asc(),),
    "popular": (Trek.available_slots.asc(),),
}


def _public_cache_key(args):
    canonical = json.dumps(sorted(args.items()), default=str)
    return "treks:list:" + hashlib.md5(canonical.encode()).hexdigest()


def _serialize_page(items, page, per_page, total):
    pages = max(1, (total + per_page - 1) // per_page)
    return {
        "items": items,
        "meta": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "pages": pages,
            "has_next": page < pages,
            "has_prev": page > 1,
        },
    }


@treks_bp.get("/treks")
def list_treks():
    args = {k: v for k, v in request.args.items()}
    try:
        page = max(1, int(args.get("page", 1)))
        per_page = min(max(int(args.get("per_page", 9)), 1), 50)
    except ValueError:
        return fail("Pagination parameters must be numbers.", 400)
    args["page"], args["per_page"] = page, per_page

    cache_key = _public_cache_key(args)
    cached = cache.get(cache_key)
    if cached is not None:
        return ok(cached["items"], message="Treks loaded.", meta={**cached["meta"], "cached": True})

    query = Trek.query.filter(Trek.status.in_([TrekStatus.OPEN, TrekStatus.APPROVED]))

    if args.get("include_past") == "1":
        pass
    else:
        query = query.filter(Trek.end_date >= date.today())

    status = (args.get("status") or "").lower()
    if status and status in TrekStatus.ALL:
        query = query.filter(Trek.status == status)

    q = (args.get("q") or "").strip()
    if q:
        like = f"%{q}%"
        query = query.filter(
            or_(Trek.name.ilike(like), Trek.location.ilike(like), Trek.region.ilike(like))
        )

    location = (args.get("location") or "").strip()
    if location:
        query = query.filter(Trek.location.ilike(f"%{location}%"))

    difficulty = (args.get("difficulty") or "").strip().lower()
    if difficulty in Difficulty.ALL:
        query = query.filter(Trek.difficulty == difficulty)

    try:
        min_duration = int(args["min_duration"]) if args.get("min_duration") else None
        max_duration = int(args["max_duration"]) if args.get("max_duration") else None
        max_price = int(args["max_price"]) if args.get("max_price") else None
    except ValueError:
        return fail("Duration and price filters must be numbers.", 400)

    if min_duration is not None:
        query = query.filter(Trek.duration_days >= min_duration)
    if max_duration is not None:
        query = query.filter(Trek.duration_days <= max_duration)
    if max_price is not None:
        query = query.filter(Trek.price <= max_price)

    if args.get("available") == "1":
        query = query.filter(Trek.available_slots > 0, Trek.status == TrekStatus.OPEN)

    sort_key = args.get("sort") or ("date" if not q else "popular")
    order = SORTS.get(sort_key, SORTS["date"])
    query = query.order_by(*order)

    total = query.count()
    treks = query.offset((page - 1) * per_page).limit(per_page).all()
    payload = {
        "items": [t.to_dict() for t in treks],
        "meta": _serialize_page([], page, per_page, total)["meta"],
    }
    cache.set(cache_key, payload, cache_ttl())
    return ok(payload["items"], message="Treks loaded.", meta=payload["meta"])


def cache_ttl():
    from flask import current_app

    return current_app.config["CACHE_TTL_LISTING"]


@treks_bp.get("/treks/<int:trek_id>")
def trek_detail(trek_id):
    trek = Trek.query.get(trek_id)
    if trek is None:
        return fail("Trek not found.", 404)
    viewer = optional_user()
    if trek.status == TrekStatus.PENDING:
        if viewer is None or viewer.role == Role.USER:
            return fail("Trek not found.", 404)
        if viewer.role == Role.STAFF and trek.assigned_staff_id != viewer.id:
            return fail("Trek not found.", 404)
    data = trek.to_dict(detailed=True)
    data["participants"] = trek.active_booking_count
    if viewer:
        from models import Booking

        mine = Booking.query.filter_by(user_id=viewer.id, trek_id=trek.id).first()
        data["my_booking"] = mine.to_dict(include_trek=False) if mine else None
    return ok(data)


@treks_bp.get("/treks/meta/filters")
def trek_filters():
    cached = cache.get("treks:filters")
    if cached:
        return ok(cached, meta={"cached": True})

    locations = [
        row[0]
        for row in Trek.query.with_entities(Trek.location)
        .filter(Trek.status.in_([TrekStatus.OPEN, TrekStatus.APPROVED]))
        .distinct()
        .order_by(Trek.location)
        .all()
    ]
    price_range = (
        Trek.query.with_entities(func.min(Trek.price), func.max(Trek.price))
        .filter(Trek.status.in_([TrekStatus.OPEN, TrekStatus.APPROVED]))
        .first()
    )
    payload = {
        "difficulties": list(Difficulty.ALL),
        "locations": locations,
        "price_min": int(price_range[0] or 0) if price_range else 0,
        "price_max": int(price_range[1] or 0) if price_range else 0,
        "duration_buckets": [
            {"label": "1-3 days", "min": 1, "max": 3},
            {"label": "4-6 days", "min": 4, "max": 6},
            {"label": "7-9 days", "min": 7, "max": 9},
            {"label": "10+ days", "min": 10, "max": 60},
        ],
    }
    cache.set("treks:filters", payload, 300)
    return ok(payload)


@meta_bp.get("/stats/landing")
def landing_stats():
    cached = cache.get("stats:landing")
    if cached:
        return ok(cached, meta={"cached": True})
    payload = public_landing_stats()
    payload["generated_at"] = date.today().isoformat()
    cache.set("stats:landing", payload, 120)
    return ok(payload)


@meta_bp.get("/meta/health")
def health():
    from flask import current_app

    from services.jobs import broker_available

    return ok(
        {
            "status": "healthy",
            "app": "Trailblaze TMA",
            "cache": cache.stats(),
            "celery_broker": "connected" if broker_available() else "offline (inline fallback active)",
            "environment": current_app.config.get("ENV", "development"),
        }
    )
