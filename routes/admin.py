"""Admin endpoints: dashboard, treks, staff, users, bookings, reports, jobs."""

import random
import secrets
from datetime import date, datetime

from flask import Blueprint, g, request
from sqlalchemy import func, or_

from constants import (
    AccountStatus,
    BookingStatus,
    Difficulty,
    NotificationKind,
    PaymentStatus,
    Role,
    TrekStatus,
)
from extensions import db
from models import Booking, ExportJob, StaffProfile, Trek, User, utcnow
from services.analytics import admin_dashboard
from services.audit import invalidate_trek_caches, log_activity
from services.auth import admin_required
from services.cache import cache
from services.emails import staff_assignment_html, staff_credentials_html
from services.jobs import broker_available, dispatch
from services.mailer import send_email
from services.notifications import notify
from services.report_builder import (
    collect_monthly_stats,
    generate_monthly_report,
    month_bounds,
    render_monthly_report_html,
)
from services.reminders import run_daily_reminders
from services.responses import fail, ok, paginated
from services.validators import (
    parse_int,
    validate_email,
    validate_name,
    validate_password,
    validate_phone,
    validate_trek_payload,
    validate_user_profile,
)

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def _pagination():
    try:
        page = max(1, int(request.args.get("page", 1) or 1))
        per_page = min(max(int(request.args.get("per_page", 10) or 10), 1), 100)
    except (TypeError, ValueError):
        page, per_page = 1, 10
    return page, per_page


def _resolve_staff(staff_id):
    staff = db.session.get(User, staff_id)
    if staff is None or staff.role != Role.STAFF:
        return None, "Selected staff member does not exist."
    if staff.status == AccountStatus.BLACKLISTED:
        return None, "Blacklisted staff cannot be assigned to treks."
    return staff, None


@admin_bp.get("/dashboard")
@admin_required
def dashboard():
    data = admin_dashboard()
    data["cache_backend"] = cache.backend
    data["broker_online"] = broker_available()
    return ok(data)


@admin_bp.get("/treks")
@admin_required
def list_treks():
    page, per_page = _pagination()
    query = Trek.query

    q = (request.args.get("q") or "").strip()
    if q:
        like = f"%{q}%"
        conditions = [Trek.name.ilike(like), Trek.location.ilike(like)]
        if q.isdigit():
            conditions.append(Trek.id == int(q))
        query = query.filter(or_(*conditions))
    status = (request.args.get("status") or "").lower()
    if status in TrekStatus.ALL:
        query = query.filter(Trek.status == status)
    difficulty = (request.args.get("difficulty") or "").lower()
    if difficulty in Difficulty.ALL:
        query = query.filter(Trek.difficulty == difficulty)
    staff_id = request.args.get("staff_id")
    if staff_id and str(staff_id).isdigit():
        query = query.filter(Trek.assigned_staff_id == int(staff_id))

    sort = request.args.get("sort") or "start_desc"
    if sort == "start_asc":
        query = query.order_by(Trek.start_date.asc())
    elif sort == "name":
        query = query.order_by(Trek.name.asc())
    elif sort == "slots":
        query = query.order_by(Trek.available_slots.asc())
    else:
        query = query.order_by(Trek.start_date.desc())

    total = query.count()
    items = query.offset((page - 1) * per_page).limit(per_page).all()
    return paginated([t.to_dict() for t in items], page, per_page, total, "Treks loaded.")


@admin_bp.post("/treks")
@admin_required
def create_trek():
    data = request.get_json(silent=True) or {}
    values, errors = validate_trek_payload(data)

    staff = None
    if values.get("assigned_staff_id"):
        staff, message = _resolve_staff(values["assigned_staff_id"])
        if message:
            errors["assigned_staff_id"] = message

    # Default workflow: a brand-new route waits for approval.
    values.setdefault("status", TrekStatus.PENDING)
    values.setdefault("highlights", DEFAULT_HIGHLIGHTS)

    if errors:
        return fail("Please correct the highlighted fields.", 422, errors)

    trek = Trek(
        **values,
        available_slots=values["total_slots"],
        created_by_id=g.current_user.id,
        cover_seed=values.get("cover_seed") or random.randint(1, 12),
    )
    db.session.add(trek)
    db.session.flush()

    if staff:
        notify(
            staff.id,
            "New trek assigned",
            f"You are now the trek leader for {trek.name} ({trek.start_date.strftime('%d %b %Y')}).",
            kind=NotificationKind.SYSTEM,
            link="/staff/treks",
        )
        send_email(staff.email, f"New trek assigned - {trek.name}", staff_assignment_html(staff, trek))

    log_activity(
        g.current_user.id,
        "trek_created",
        "trek",
        trek.id,
        f"Created trek {trek.name} in {trek.location}.",
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(trek.to_dict(detailed=True), "Trek created successfully.", 201)


DEFAULT_HIGHLIGHTS = (
    "Sunrise ridge walk with panoramic valley views\n"
    "Certified trek leader and safety briefing\n"
    "Local homestay with home-cooked meals\n"
    "Small groups of up to 12 trekkers"
)


@admin_bp.get("/treks/<int:trek_id>")
@admin_required
def get_trek(trek_id):
    trek = db.session.get(Trek, trek_id)
    if trek is None:
        return fail("Trek not found.", 404)
    data = trek.to_dict(detailed=True)
    data["participants"] = trek.active_booking_count
    data["bookings"] = [
        b.to_dict(include_user=True) for b in trek.bookings.order_by(Booking.booking_date).all()
    ]
    return ok(data)


@admin_bp.put("/treks/<int:trek_id>")
@admin_required
def update_trek(trek_id):
    trek = db.session.get(Trek, trek_id)
    if trek is None:
        return fail("Trek not found.", 404)

    data = request.get_json(silent=True) or {}
    values, errors = validate_trek_payload(data, partial=True)

    new_staff = trek.assigned_staff
    if "assigned_staff_id" in data:
        # The validator omits null/blank values, so handle clearing a leader
        # explicitly here rather than silently ignoring the request.
        values.pop("assigned_staff_id", None)
        raw_staff_id = data.get("assigned_staff_id")
        if raw_staff_id in (None, "", 0):
            new_staff = None
        else:
            staff_id, staff_error = parse_int(raw_staff_id, "Assigned staff", 1)
            if staff_error:
                errors["assigned_staff_id"] = staff_error
            else:
                new_staff, message = _resolve_staff(staff_id)
                if message:
                    errors["assigned_staff_id"] = message

    if errors:
        return fail("Please correct the highlighted fields.", 422, errors)

    if values.get("status") == TrekStatus.OPEN and trek.status == TrekStatus.PENDING:
        return fail(
            "Approve this trek before opening it for bookings.",
            409,
            {"status": "Pending treks must be approved first."},
            code="approval_required",
        )

    booked = trek.total_slots - trek.available_slots
    if "total_slots" in values and values["total_slots"] < booked:
        return fail(
            f"Total slots cannot be less than the {booked} seats already booked.",
            422,
            {"total_slots": "Below current bookings."},
        )
    if "total_slots" in values:
        values["available_slots"] = values["total_slots"] - booked

    if "status" in values:
        _apply_trek_status(trek, values["status"])
    values.pop("status", None)

    if new_staff is not trek.assigned_staff:
        trek.assigned_staff_id = new_staff.id if new_staff else None
        values.pop("assigned_staff_id", None)
        if new_staff:
            notify(
                new_staff.id,
                "Trek reassigned to you",
                f"{trek.name} ({trek.start_date.strftime('%d %b %Y')}) is now your responsibility.",
                kind=NotificationKind.SYSTEM,
                link="/staff/treks",
            )
            send_email(
                new_staff.email,
                f"New trek assigned - {trek.name}",
                staff_assignment_html(new_staff, trek),
            )

    for key, value in values.items():
        setattr(trek, key, value)

    log_activity(
        g.current_user.id, "trek_updated", "trek", trek.id, f"Updated trek {trek.name}."
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(trek.to_dict(detailed=True), "Trek updated successfully.")


def _apply_trek_status(trek, status):
    if status == TrekStatus.COMPLETED:
        trek.completed_at = utcnow()
        if not trek.started_at:
            trek.started_at = trek.completed_at
        for booking in trek.bookings.filter_by(status=BookingStatus.BOOKED).all():
            booking.status = BookingStatus.COMPLETED
            booking.completed_at = utcnow()
            notify(
                booking.user_id,
                "Trek completed",
                f"{trek.name} is complete. It now appears in your trekking history.",
                kind=NotificationKind.SYSTEM,
                link="/app/history",
            )
    trek.status = status


@admin_bp.patch("/treks/<int:trek_id>/status")
@admin_required
def change_trek_status(trek_id):
    trek = db.session.get(Trek, trek_id)
    if trek is None:
        return fail("Trek not found.", 404)
    status = str((request.get_json(silent=True) or {}).get("status", "")).lower()
    if status not in TrekStatus.ALL:
        return fail("Invalid trek status.", 422, {"status": "Choose a valid status."})
    if status == TrekStatus.OPEN and trek.status == TrekStatus.PENDING:
        return fail(
            "Approve this trek before opening it for bookings.",
            409,
            {"status": "Pending treks must be approved first."},
            code="approval_required",
        )
    if status == TrekStatus.OPEN and trek.end_date < date.today():
        return fail("A past trek cannot be opened for bookings.", 409)

    _apply_trek_status(trek, status)
    log_activity(
        g.current_user.id,
        "trek_status",
        "trek",
        trek.id,
        f"{trek.name} moved to {status.title()}.",
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(trek.to_dict(), f"Trek marked as {status.title()}.")


@admin_bp.delete("/treks/<int:trek_id>")
@admin_required
def delete_trek(trek_id):
    trek = db.session.get(Trek, trek_id)
    if trek is None:
        return fail("Trek not found.", 404)

    booking_count = trek.bookings.count()
    if booking_count:
        return fail(
            f"This trek has {booking_count} booking(s). Close it instead of deleting to preserve history.",
            409,
            code="trek_has_bookings",
        )
    name = trek.name
    db.session.delete(trek)
    log_activity(g.current_user.id, "trek_deleted", "trek", trek_id, f"Deleted trek {name}.")
    db.session.commit()
    invalidate_trek_caches()
    return ok(None, "Trek deleted.")


@admin_bp.post("/treks/<int:trek_id>/assign-staff")
@admin_required
def assign_staff(trek_id):
    trek = db.session.get(Trek, trek_id)
    if trek is None:
        return fail("Trek not found.", 404)

    data = request.get_json(silent=True) or {}
    staff_id = data.get("staff_id")
    staff = None
    if staff_id not in (None, "", 0):
        staff, message = _resolve_staff(staff_id)
        if message:
            return fail(message, 422, {"staff_id": message})

    trek.assigned_staff_id = staff.id if staff else None
    if staff:
        notify(
            staff.id,
            "New trek assigned",
            f"You are now the trek leader for {trek.name} ({trek.start_date.strftime('%d %b %Y')}).",
            kind=NotificationKind.SYSTEM,
            link="/staff/treks",
        )
        send_email(staff.email, f"New trek assigned - {trek.name}", staff_assignment_html(staff, trek))

    log_activity(
        g.current_user.id,
        "staff_assigned",
        "trek",
        trek.id,
        f"{staff.name if staff else 'Unassigned'} set as leader for {trek.name}.",
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(trek.to_dict(), "Staff assignment updated.")


@admin_bp.get("/treks/<int:trek_id>/participants")
@admin_required
def trek_participants(trek_id):
    trek = db.session.get(Trek, trek_id)
    if trek is None:
        return fail("Trek not found.", 404)
    bookings = trek.bookings.order_by(Booking.booking_date).all()
    return ok(
        {
            "trek": trek.to_dict(detailed=True),
            "participants": [b.to_dict(include_user=True) for b in bookings],
        }
    )


# ---------------------------------------------------------------------------
# Staff management
# ---------------------------------------------------------------------------
@admin_bp.get("/staff")
@admin_required
def list_staff():
    page, per_page = _pagination()
    query = User.query.filter_by(role=Role.STAFF)
    q = (request.args.get("q") or "").strip()
    if q:
        like = f"%{q}%"
        conditions = [User.name.ilike(like), User.email.ilike(like)]
        if q.isdigit():
            conditions.append(User.id == int(q))
        query = query.filter(or_(*conditions))
    status = (request.args.get("status") or "").lower()
    if status in AccountStatus.ALL:
        query = query.filter(User.status == status)
    query = query.order_by(User.created_at.desc())
    total = query.count()
    staff = query.offset((page - 1) * per_page).limit(per_page).all()
    items = []
    for member in staff:
        payload = member.to_dict()
        payload["trek_count"] = Trek.query.filter_by(assigned_staff_id=member.id).count()
        payload["active_trek_count"] = Trek.query.filter(
            Trek.assigned_staff_id == member.id,
            Trek.status.in_([TrekStatus.APPROVED, TrekStatus.OPEN, TrekStatus.CLOSED]),
        ).count()
        items.append(payload)
    return paginated(items, page, per_page, total, "Staff loaded.")


@admin_bp.post("/staff")
@admin_required
def create_staff():
    data = request.get_json(silent=True) or {}
    errors = {}
    for field, message in (
        ("name", validate_name(data.get("name"))),
        ("email", validate_email(data.get("email"))),
        ("phone", validate_phone(data.get("phone"))),
    ):
        if message:
            errors[field] = message

    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    generated = False
    if not password:
        password = "Trek@" + secrets.token_hex(4)
        generated = True
    else:
        message = validate_password(password)
        if message:
            errors["password"] = message

    if not errors and User.query.filter(func.lower(User.email) == email).first():
        errors["email"] = "An account with this email already exists."
    if errors:
        return fail("Please correct the highlighted fields.", 422, errors)

    experience, exp_error = parse_int(data.get("experience_years", 1), "Experience", 0, 50)
    if exp_error:
        return fail(exp_error, 422, {"experience_years": exp_error})

    staff = User(
        name=(data.get("name") or "").strip(),
        email=email,
        role=Role.STAFF,
        phone=(data.get("phone") or "").strip() or None,
        city=(data.get("city") or "").strip() or None,
        status=AccountStatus.ACTIVE,
    )
    staff.set_password(password)
    db.session.add(staff)
    db.session.flush()

    profile = StaffProfile(
        user_id=staff.id,
        designation=(data.get("designation") or "Trek Leader").strip()[:80],
        experience_years=experience,
        specialization=(data.get("specialization") or "").strip()[:120] or None,
        bio=(data.get("bio") or "").strip() or None,
    )
    db.session.add(profile)
    notify(
        staff.id,
        "Welcome to the Trailblaze crew",
        "Your staff account is active. Review your assigned treks.",
        kind=NotificationKind.SYSTEM,
        link="/staff/treks",
    )
    send_email(
        staff.email,
        "Your Trailblaze staff account",
        staff_credentials_html(staff, password),
    )
    log_activity(
        g.current_user.id, "staff_created", "user", staff.id, f"Added staff member {staff.name}."
    )
    db.session.commit()

    payload = staff.to_dict()
    if generated:
        payload["temporary_password"] = password
    return ok(payload, "Trek staff added successfully.", 201)


@admin_bp.put("/staff/<int:staff_id>")
@admin_required
def update_staff(staff_id):
    staff = db.session.get(User, staff_id)
    if staff is None or staff.role != Role.STAFF:
        return fail("Staff member not found.", 404)

    data = request.get_json(silent=True) or {}
    values, errors = validate_user_profile(data)

    if "email" in data:
        email = (data.get("email") or "").strip().lower()
        message = validate_email(email)
        if message:
            errors["email"] = message
        elif email != staff.email and User.query.filter(func.lower(User.email) == email).first():
            errors["email"] = "This email is already in use."
        else:
            values["email"] = email

    profile = staff.staff_profile
    if profile is None:
        profile = StaffProfile(user_id=staff.id)
        db.session.add(profile)

    if "designation" in data:
        designation = (data.get("designation") or "").strip()
        if len(designation) > 80:
            errors["designation"] = "Designation cannot exceed 80 characters."
        else:
            profile.designation = designation or "Trek Leader"
    if "experience_years" in data:
        experience, message = parse_int(data.get("experience_years"), "Experience", 0, 50)
        if message:
            errors["experience_years"] = message
        else:
            profile.experience_years = experience
    if "specialization" in data:
        profile.specialization = (data.get("specialization") or "").strip()[:120] or None
    if "bio" in data:
        profile.bio = (data.get("bio") or "").strip() or None

    if errors:
        return fail("Please correct the highlighted fields.", 422, errors)

    for key, value in values.items():
        setattr(staff, key, value)
    log_activity(
        g.current_user.id, "staff_updated", "user", staff.id, f"Updated staff profile {staff.name}."
    )
    db.session.commit()
    return ok(staff.to_dict(), "Staff profile updated.")


@admin_bp.patch("/staff/<int:staff_id>/status")
@admin_required
def staff_status(staff_id):
    staff = db.session.get(User, staff_id)
    if staff is None or staff.role != Role.STAFF:
        return fail("Staff member not found.", 404)
    status = str((request.get_json(silent=True) or {}).get("status", "")).lower()
    if status not in (AccountStatus.ACTIVE, AccountStatus.INACTIVE, AccountStatus.BLACKLISTED):
        return fail("Invalid account status.", 422)

    staff.status = status
    if status in (AccountStatus.INACTIVE, AccountStatus.BLACKLISTED):
        active = Trek.query.filter(
            Trek.assigned_staff_id == staff.id,
            Trek.status.in_([TrekStatus.PENDING, TrekStatus.APPROVED, TrekStatus.OPEN]),
        ).all()
        for trek in active:
            trek.assigned_staff_id = None
            trek.status = TrekStatus.CLOSED
        notify(
            staff.id,
            f"Account {status}",
            f"Your staff account is now {status}. Active treks were unassigned so the admin can reassign them.",
            kind=NotificationKind.SYSTEM,
        )
    log_activity(
        g.current_user.id,
        "staff_status",
        "user",
        staff.id,
        f"{staff.name} set to {status}.",
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(staff.to_dict(), f"Staff account {status}.")


@admin_bp.delete("/staff/<int:staff_id>")
@admin_required
def delete_staff(staff_id):
    staff = db.session.get(User, staff_id)
    if staff is None or staff.role != Role.STAFF:
        return fail("Staff member not found.", 404)
    trek_count = Trek.query.filter_by(assigned_staff_id=staff.id).count()
    if trek_count:
        return fail(
            f"Reassign the {trek_count} trek(s) led by this staff member before deleting the account.",
            409,
        )
    name = staff.name
    db.session.delete(staff)
    log_activity(g.current_user.id, "staff_deleted", "user", staff_id, f"Deleted staff {name}.")
    db.session.commit()
    return ok(None, "Staff account removed.")


# ---------------------------------------------------------------------------
# User management
# ---------------------------------------------------------------------------
@admin_bp.get("/users")
@admin_required
def list_users():
    page, per_page = _pagination()
    query = User.query.filter(User.role != Role.ADMIN)
    q = (request.args.get("q") or "").strip()
    if q:
        like = f"%{q}%"
        conditions = [User.name.ilike(like), User.email.ilike(like)]
        if q.isdigit():
            conditions.append(User.id == int(q))
        query = query.filter(or_(*conditions))
    role = (request.args.get("role") or "").lower()
    if role in (Role.USER, Role.STAFF):
        query = query.filter(User.role == role)
    status = (request.args.get("status") or "").lower()
    if status in AccountStatus.ALL:
        query = query.filter(User.status == status)

    query = query.order_by(User.created_at.desc())
    total = query.count()
    users = query.offset((page - 1) * per_page).limit(per_page).all()
    items = []
    for user in users:
        payload = user.to_dict()
        payload["booking_count"] = user.bookings.filter(Booking.status != BookingStatus.CANCELLED).count()
        payload["treks_completed"] = user.bookings.filter(
            Booking.status == BookingStatus.COMPLETED
        ).count()
        items.append(payload)
    return paginated(items, page, per_page, total, "Users loaded.")


@admin_bp.get("/users/<int:user_id>")
@admin_required
def get_user(user_id):
    user = db.session.get(User, user_id)
    if user is None:
        return fail("User not found.", 404)
    bookings = user.bookings.order_by(Booking.booking_date.desc()).all()
    data = user.to_dict()
    data["bookings"] = [b.to_dict() for b in bookings]
    data["stats"] = {
        "bookings": len([b for b in bookings if b.status != BookingStatus.CANCELLED]),
        "completed": len([b for b in bookings if b.status == BookingStatus.COMPLETED]),
        "spent": sum(b.amount for b in bookings if b.status != BookingStatus.CANCELLED),
    }
    return ok(data)


@admin_bp.patch("/users/<int:user_id>/status")
@admin_required
def user_status(user_id):
    user = db.session.get(User, user_id)
    if user is None:
        return fail("User not found.", 404)
    if user.role == Role.ADMIN:
        return fail("The administrator account cannot be modified.", 403)

    status = str((request.get_json(silent=True) or {}).get("status", "")).lower()
    if status not in (AccountStatus.ACTIVE, AccountStatus.INACTIVE, AccountStatus.BLACKLISTED):
        return fail("Invalid account status.", 422)

    cancelled = 0
    if status in (AccountStatus.INACTIVE, AccountStatus.BLACKLISTED) and user.role == Role.USER:
        for booking in user.bookings.filter_by(status=BookingStatus.BOOKED).all():
            if booking.trek and booking.trek.status != TrekStatus.COMPLETED:
                booking.status = BookingStatus.CANCELLED
                booking.cancelled_at = utcnow()
                if booking.payment_status == PaymentStatus.PAID:
                    booking.payment_status = PaymentStatus.REFUNDED
                booking.trek.available_slots = min(
                    booking.trek.total_slots, booking.trek.available_slots + booking.seats
                )
                cancelled += 1

    user.status = status
    notify(
        user.id,
        "Account status updated",
        f"Your account is now {status}. Contact the administrator if you believe this is a mistake.",
        kind=NotificationKind.SYSTEM,
    )
    log_activity(
        g.current_user.id,
        "user_status",
        "user",
        user.id,
        f"{user.name} set to {status}" + (f"; {cancelled} booking(s) released." if cancelled else "."),
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(
        user.to_dict(),
        f"User {status}." + (f" {cancelled} active booking(s) were cancelled." if cancelled else ""),
    )


# ---------------------------------------------------------------------------
# Bookings + search
# ---------------------------------------------------------------------------
@admin_bp.get("/bookings")
@admin_required
def list_bookings():
    page, per_page = _pagination()
    query = Booking.query.join(User, User.id == Booking.user_id).join(Trek, Trek.id == Booking.trek_id)

    q = (request.args.get("q") or "").strip()
    if q:
        like = f"%{q}%"
        conditions = [
            User.name.ilike(like),
            User.email.ilike(like),
            Trek.name.ilike(like),
            Trek.location.ilike(like),
        ]
        if q.isdigit():
            conditions.append(Booking.id == int(q))
        query = query.filter(or_(*conditions))
    status = (request.args.get("status") or "").lower()
    if status in BookingStatus.ALL:
        query = query.filter(Booking.status == status)
    trek_id = request.args.get("trek_id")
    if trek_id and trek_id.isdigit():
        query = query.filter(Booking.trek_id == int(trek_id))
    date_from = request.args.get("from")
    date_to = request.args.get("to")
    for value, column, label in ((date_from, Booking.booking_date, "from"), (date_to, Booking.booking_date, "to")):
        if value:
            try:
                parsed = datetime.strptime(value, "%Y-%m-%d")
            except ValueError:
                return fail(f"Invalid {label} date. Use YYYY-MM-DD.", 400)
            query = query.filter(column >= parsed if label == "from" else column <= parsed.replace(hour=23, minute=59))

    summary_rows = query.with_entities(
        func.count(Booking.id), func.coalesce(func.sum(Booking.seats), 0), func.coalesce(func.sum(Booking.amount), 0)
    ).first()
    total = summary_rows[0] if summary_rows else 0
    summary = {
        "count": total,
        "seats": int(summary_rows[1] or 0) if summary_rows else 0,
        "amount": int(summary_rows[2] or 0) if summary_rows else 0,
    }

    query = query.order_by(Booking.booking_date.desc())
    items = query.offset((page - 1) * per_page).limit(per_page).all()
    pages = max(1, (total + per_page - 1) // per_page)
    return ok(
        [b.to_dict(include_user=True) for b in items],
        "Bookings loaded.",
        200,
        {
            "page": page,
            "per_page": per_page,
            "total": total,
            "pages": pages,
            "has_next": page < pages,
            "has_prev": page > 1,
            "summary": summary,
        },
    )


@admin_bp.patch("/bookings/<int:booking_id>")
@admin_required
def admin_update_booking(booking_id):
    booking = db.session.get(Booking, booking_id)
    if booking is None:
        return fail("Booking not found.", 404)
    data = request.get_json(silent=True) or {}
    status = str(data.get("status", "")).lower()
    if status not in (BookingStatus.CANCELLED, BookingStatus.COMPLETED):
        return fail("Admins can only cancel or complete a booking.", 422)

    if status == BookingStatus.CANCELLED:
        if booking.status == BookingStatus.CANCELLED:
            return fail("Booking is already cancelled.", 409)
        if booking.status == BookingStatus.COMPLETED:
            return fail("Completed bookings cannot be cancelled.", 409)
        if booking.trek:
            booking.trek.available_slots = min(
                booking.trek.total_slots, booking.trek.available_slots + booking.seats
            )
        booking.cancelled_at = utcnow()
        if booking.payment_status == PaymentStatus.PAID:
            booking.payment_status = PaymentStatus.REFUNDED
        notify(
            booking.user_id,
            "Booking cancelled by admin",
            f"Your booking {booking.reference()} for {booking.trek.name if booking.trek else 'the trek'} was cancelled by the administrator.",
            kind=NotificationKind.BOOKING,
            link="/app/bookings",
        )
    else:
        if booking.status != BookingStatus.BOOKED:
            return fail("Only active bookings can be marked completed.", 409)
        booking.completed_at = utcnow()

    booking.status = status
    log_activity(
        g.current_user.id,
        "booking_status",
        "booking",
        booking.id,
        f"Booking {booking.reference()} set to {status}.",
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(booking.to_dict(), f"Booking marked as {status}.")


@admin_bp.get("/search")
@admin_required
def search():
    q = (request.args.get("q") or "").strip()
    if len(q) < 2:
        return ok({"users": [], "staff": [], "treks": [], "bookings": []}, "Enter at least 2 characters.")

    like = f"%{q}%"
    user_conditions = [User.name.ilike(like), User.email.ilike(like)]
    staff_conditions = [User.name.ilike(like), User.email.ilike(like)]
    trek_conditions = [Trek.name.ilike(like), Trek.location.ilike(like)]
    if q.isdigit():
        user_conditions.append(User.id == int(q))
        staff_conditions.append(User.id == int(q))
        trek_conditions.append(Trek.id == int(q))

    users = (
        User.query.filter(User.role == Role.USER, or_(*user_conditions))
        .limit(5)
        .all()
    )
    staff = (
        User.query.filter(User.role == Role.STAFF, or_(*staff_conditions))
        .limit(5)
        .all()
    )
    treks = (
        Trek.query.filter(or_(*trek_conditions))
        .limit(5)
        .all()
    )
    bookings = []
    if q.isdigit():
        found = db.session.get(Booking, int(q))
        if found:
            bookings = [found.to_dict(include_user=True)]
    return ok(
        {
            "users": [u.to_dict() for u in users],
            "staff": [s.to_dict() for s in staff],
            "treks": [t.to_dict() for t in treks],
            "bookings": bookings,
        },
        f"Results for '{q}'.",
    )


# ---------------------------------------------------------------------------
# Reports, jobs and observability
# ---------------------------------------------------------------------------
@admin_bp.get("/reports/monthly")
@admin_required
def monthly_report():
    month = request.args.get("month")
    try:
        start, end, label = month_bounds(month)
    except ValueError as exc:
        return fail(str(exc), 400)
    stats = collect_monthly_stats(start, end)
    html = render_monthly_report_html(stats)
    return ok({"stats": stats, "html": html, "month": label})


@admin_bp.post("/reports/monthly/send")
@admin_required
def send_monthly_report():
    data = request.get_json(silent=True) or {}
    month = data.get("month")
    try:
        month_bounds(month)
    except ValueError as exc:
        return fail(str(exc), 400)

    result = dispatch("tasks.send_monthly_report", month)
    if result["queued"]:
        return ok(
            {"mode": "celery", "month": month or "previous month"},
            "Report generation queued. The admin will receive an email shortly.",
        )

    stats, _html, path, delivery = generate_monthly_report(month, send=True)
    log_activity(
        g.current_user.id,
        "report_sent",
        "report",
        None,
        f"Monthly report for {stats['month']} generated (inline fallback).",
    )
    db.session.commit()
    return ok(
        {
            "mode": "inline",
            "month": stats["month"],
            "file": path,
            "email": delivery,
        },
        "Report generated and emailed (inline mode because Redis/Celery is offline).",
    )


@admin_bp.post("/jobs/reminders")
@admin_required
def trigger_reminders():
    result = dispatch("tasks.send_daily_reminders")
    if result["queued"]:
        return ok({"mode": "celery"}, "Daily reminder job queued for the Celery worker.")
    summary = run_daily_reminders()
    log_activity(
        g.current_user.id,
        "reminders_sent",
        "job",
        None,
        f"Daily reminders executed inline for {summary['treks']} trek(s).",
    )
    db.session.commit()
    return ok({"mode": "inline", **summary}, "Reminders sent (inline mode).")


@admin_bp.get("/jobs/schedule")
@admin_required
def job_schedule():
    return ok(
        {
            "broker_online": broker_available(),
            "schedule": [
                {
                    "name": "Daily trek reminders",
                    "task": "tasks.send_daily_reminders",
                    "cron": "Every day at 08:00 IST",
                    "next": "Upcoming treks within 7 days",
                },
                {
                    "name": "Monthly activity report",
                    "task": "tasks.send_monthly_report",
                    "cron": "1st of every month at 09:00 IST",
                    "next": "HTML report emailed to the admin",
                },
            ],
        }
    )


@admin_bp.get("/activity")
@admin_required
def activity():
    from models import ActivityLog

    page, per_page = _pagination()
    query = ActivityLog.query.order_by(ActivityLog.created_at.desc())
    total = query.count()
    items = query.offset((page - 1) * per_page).limit(per_page).all()
    return paginated([a.to_dict() for a in items], page, per_page, total, "Activity loaded.")


@admin_bp.get("/exports")
@admin_required
def exports():
    page, per_page = _pagination()
    query = ExportJob.query.order_by(ExportJob.created_at.desc())
    total = query.count()
    jobs = query.offset((page - 1) * per_page).limit(per_page).all()
    items = []
    for job in jobs:
        payload = job.to_dict()
        payload["user"] = {"id": job.user.id, "name": job.user.name, "email": job.user.email} if job.user else None
        items.append(payload)
    return paginated(items, page, per_page, total, "Export jobs loaded.")


@admin_bp.get("/cache")
@admin_required
def cache_info():
    return ok(cache.stats(), "Cache statistics.")


@admin_bp.post("/cache/clear")
@admin_required
def clear_cache():
    cache.invalidate("")
    log_activity(g.current_user.id, "cache_cleared", "system", None, "Redis cache cleared by admin.")
    db.session.commit()
    return ok(cache.stats(), "Cache cleared.")
