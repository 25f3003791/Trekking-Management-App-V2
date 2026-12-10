"""Aggregations used by dashboards, reports and the public landing page."""

from datetime import date, datetime, timedelta

from sqlalchemy import func

from constants import AccountStatus, BookingStatus, PaymentStatus, Role, TrekStatus
from extensions import db
from models import ActivityLog, Booking, Trek, User
from services.cache import cache


def monthly_booking_series(months=6):
    """Bookings (non-cancelled) per month for the last n months."""
    today = date.today()
    start_month = (today.replace(day=1) - timedelta(days=31 * (months - 1))).replace(day=1)
    rows = (
        db.session.query(
            func.strftime("%Y-%m", Booking.booking_date).label("month"),
            func.count(Booking.id),
            func.coalesce(func.sum(Booking.seats), 0),
        )
        .filter(Booking.booking_date >= datetime.combine(start_month, datetime.min.time()))
        .filter(Booking.status != BookingStatus.CANCELLED)
        .group_by("month")
        .all()
    )
    found = {row[0]: (row[1], row[2]) for row in rows}
    labels, bookings, participants = [], [], []
    cursor = start_month
    while cursor <= today:
        key = cursor.strftime("%Y-%m")
        labels.append(cursor.strftime("%b %Y"))
        bookings.append(found.get(key, (0, 0))[0])
        participants.append(int(found.get(key, (0, 0))[1]))
        cursor = (cursor.replace(day=28) + timedelta(days=5)).replace(day=1)
    return {"labels": labels, "bookings": bookings, "participants": participants}


def popular_treks(limit=5):
    rows = (
        db.session.query(
            Trek.id,
            Trek.name,
            Trek.location,
            Trek.difficulty,
            func.coalesce(func.sum(Booking.seats), 0).label("participants"),
        )
        .join(Booking, Booking.trek_id == Trek.id)
        .filter(Booking.status != BookingStatus.CANCELLED)
        .group_by(Trek.id)
        .order_by(func.sum(Booking.seats).desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": row.id,
            "name": row.name,
            "location": row.location,
            "difficulty": row.difficulty,
            "participants": int(row.participants),
        }
        for row in rows
    ]


def difficulty_distribution():
    rows = (
        db.session.query(Trek.difficulty, func.count(Trek.id))
        .group_by(Trek.difficulty)
        .all()
    )
    mapping = {row[0]: row[1] for row in rows}
    return {key: mapping.get(key, 0) for key in ("easy", "moderate", "hard")}


def admin_dashboard():
    today = date.today()
    total_treks = Trek.query.count()
    total_users = User.query.filter_by(role=Role.USER).count()
    total_staff = User.query.filter_by(role=Role.STAFF).count()
    total_bookings = Booking.query.count()
    active_bookings = Booking.query.filter(Booking.status == BookingStatus.BOOKED).count()
    revenue = (
        db.session.query(func.coalesce(func.sum(Booking.amount), 0))
        .filter(Booking.status != BookingStatus.CANCELLED)
        .scalar()
    )
    status_counts = {
        status: Trek.query.filter_by(status=status).count() for status in TrekStatus.ALL
    }
    upcoming = Trek.query.filter(
        Trek.start_date >= today, Trek.status.in_([TrekStatus.OPEN, TrekStatus.APPROVED])
    ).count()
    blacklisted = User.query.filter_by(status=AccountStatus.BLACKLISTED).count()
    participants = (
        db.session.query(func.coalesce(func.sum(Booking.seats), 0))
        .filter(Booking.status != BookingStatus.CANCELLED)
        .scalar()
    )
    recent_bookings = (
        Booking.query.order_by(Booking.booking_date.desc()).limit(6).all()
    )
    recent_activity = ActivityLog.query.order_by(ActivityLog.created_at.desc()).limit(8).all()
    return {
        "cards": {
            "total_treks": total_treks,
            "total_users": total_users,
            "total_staff": total_staff,
            "total_bookings": total_bookings,
            "active_bookings": active_bookings,
            "upcoming_treks": upcoming,
            "revenue": int(revenue or 0),
            "participants": int(participants or 0),
            "blacklisted": blacklisted,
        },
        "status_counts": status_counts,
        "monthly": monthly_booking_series(),
        "popular": popular_treks(),
        "difficulty": difficulty_distribution(),
        "recent_bookings": [b.to_dict(include_user=True) for b in recent_bookings],
        "recent_activity": [a.to_dict() for a in recent_activity],
        "cache": cache.stats(),
    }


def public_landing_stats():
    today = date.today()
    total_treks = Trek.query.filter(
        Trek.status.in_([TrekStatus.OPEN, TrekStatus.APPROVED, TrekStatus.COMPLETED])
    ).count()
    total_trekkers = User.query.filter_by(role=Role.USER, status=AccountStatus.ACTIVE).count()
    total_bookings = Booking.query.filter(Booking.status != BookingStatus.CANCELLED).count()
    completed_treks = Trek.query.filter_by(status=TrekStatus.COMPLETED).count()
    open_treks = Trek.query.filter(
        Trek.status == TrekStatus.OPEN, Trek.start_date >= today
    ).count()
    participants = (
        db.session.query(func.coalesce(func.sum(Booking.seats), 0))
        .filter(Booking.status != BookingStatus.CANCELLED)
        .scalar()
    )
    return {
        "total_treks": total_treks,
        "total_trekkers": total_trekkers,
        "total_bookings": total_bookings,
        "completed_treks": completed_treks,
        "open_treks": open_treks,
        "participants": int(participants or 0),
        "popular": popular_treks(3),
        "difficulty": difficulty_distribution(),
    }


def user_dashboard(user_id):
    today = date.today()
    bookings = Booking.query.filter_by(user_id=user_id).all()
    active = [b for b in bookings if b.status == BookingStatus.BOOKED]
    completed = [b for b in bookings if b.status == BookingStatus.COMPLETED]
    upcoming = [b for b in active if b.trek and b.trek.start_date >= today]
    next_trek = sorted(upcoming, key=lambda b: b.trek.start_date)[0] if upcoming else None
    trail_days = sum((b.trek.duration_days or 0) for b in completed if b.trek)
    return {
        "cards": {
            "active_bookings": len(active),
            "completed_treks": len(completed),
            "upcoming": len(upcoming),
            "total_spent": sum(b.amount for b in bookings if b.status != BookingStatus.CANCELLED),
            "trail_days": trail_days,
        },
        "next_trek": next_trek.to_dict() if next_trek else None,
        "history": [b.to_dict() for b in sorted(bookings, key=lambda b: b.booking_date, reverse=True)[:6]],
    }


def staff_dashboard(user_id):
    treks = (
        Trek.query.filter_by(assigned_staff_id=user_id)
        .order_by(Trek.start_date.desc())
        .all()
    )
    today = date.today()
    active = [t for t in treks if t.status in (TrekStatus.OPEN, TrekStatus.APPROVED, TrekStatus.CLOSED)]
    participants = sum(max(0, t.total_slots - t.available_slots) for t in active)
    upcoming = [t for t in treks if t.start_date >= today and t.status != TrekStatus.COMPLETED]
    return {
        "cards": {
            "assigned_treks": len(treks),
            "active_treks": len(active),
            "participants": participants,
            "upcoming": len(upcoming),
            "completed": len([t for t in treks if t.status == TrekStatus.COMPLETED]),
        },
        "treks": [t.to_dict() for t in treks],
    }
