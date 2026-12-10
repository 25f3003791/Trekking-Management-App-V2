"""Trek staff operations - restricted to treks assigned by the admin."""

from datetime import date

from flask import Blueprint, g, request

from constants import (
    BookingStatus,
    NotificationKind,
    PaymentStatus,
    TrekStatus,
)
from extensions import db
from models import Booking, Trek, utcnow
from services.analytics import staff_dashboard
from services.audit import invalidate_trek_caches, log_activity
from services.auth import staff_required
from services.notifications import notify
from services.responses import fail, ok
from services.validators import parse_int

staff_bp = Blueprint("staff", __name__, url_prefix="/api/staff")


def _assigned_trek(trek_id):
    trek = db.session.get(Trek, trek_id)
    if trek is None:
        return None, fail("Trek not found.", 404)
    if trek.assigned_staff_id != g.current_user.id:
        return None, fail("You can only manage treks assigned to you.", 403, code="not_assigned")
    return trek, None


@staff_bp.get("/dashboard")
@staff_required
def dashboard():
    data = staff_dashboard(g.current_user.id)
    data["profile"] = g.current_user.to_dict()
    return ok(data)


@staff_bp.get("/treks")
@staff_required
def list_treks():
    query = Trek.query.filter_by(assigned_staff_id=g.current_user.id)
    status = (request.args.get("status") or "").lower()
    if status in TrekStatus.ALL:
        query = query.filter(Trek.status == status)
    treks = query.order_by(Trek.start_date.desc()).all()
    return ok([t.to_dict() for t in treks], "Assigned treks loaded.")


@staff_bp.get("/treks/<int:trek_id>")
@staff_required
def trek_detail(trek_id):
    trek, error = _assigned_trek(trek_id)
    if error:
        return error
    data = trek.to_dict(detailed=True)
    participants = (
        Booking.query.filter_by(trek_id=trek.id)
        .filter(Booking.status != BookingStatus.CANCELLED)
        .order_by(Booking.booking_date)
        .all()
    )
    data["participants"] = [b.to_dict(include_user=True) for b in participants]
    data["capacity"] = trek.total_slots
    return ok(data)


@staff_bp.patch("/treks/<int:trek_id>")
@staff_required
def update_trek(trek_id):
    trek, error = _assigned_trek(trek_id)
    if error:
        return error
    if trek.status == TrekStatus.COMPLETED:
        return fail("Completed treks are read-only.", 409)

    data = request.get_json(silent=True) or {}
    errors = {}
    changed = []

    if "status" in data:
        status = str(data["status"]).lower()
        if status not in (TrekStatus.OPEN, TrekStatus.CLOSED):
            errors["status"] = "Staff can only open or close a trek."
        elif status == TrekStatus.OPEN and trek.status == TrekStatus.PENDING:
            errors["status"] = "The admin must approve this trek before it can be opened."
        elif status == TrekStatus.OPEN and trek.start_date < date.today():
            errors["status"] = "A trek whose start date has passed cannot be reopened."
        else:
            trek.status = status
            changed.append("status")

    if "total_slots" in data:
        total, err = parse_int(data["total_slots"], "Total slots", 1, 200)
        if err:
            errors["total_slots"] = err
        elif total < trek.seats_booked:
            errors["total_slots"] = f"Cannot be lower than the {trek.seats_booked} seats already booked."
        else:
            delta = total - trek.total_slots
            trek.total_slots = total
            trek.available_slots = max(0, min(total, trek.available_slots + delta))
            changed.append("total_slots")

    if "available_slots" in data:
        available, err = parse_int(data["available_slots"], "Available slots", 0, 200)
        if err:
            errors["available_slots"] = err
        elif available > trek.total_slots - trek.seats_booked:
            errors["available_slots"] = (
                f"At most {max(0, trek.total_slots - trek.seats_booked)} slots can be open now."
            )
        else:
            trek.available_slots = available
            changed.append("available_slots")

    if "meeting_point" in data:
        meeting = (data.get("meeting_point") or "").strip()
        if len(meeting) > 160:
            errors["meeting_point"] = "Meeting point cannot exceed 160 characters."
        else:
            trek.meeting_point = meeting or None
            changed.append("meeting_point")

    if errors:
        return fail("Please correct the highlighted fields.", 422, errors)

    if changed:
        log_activity(
            g.current_user.id,
            "trek_updated",
            "trek",
            trek.id,
            f"{g.current_user.name} updated {', '.join(changed)} for {trek.name}.",
        )
        db.session.commit()
        invalidate_trek_caches()

    return ok(trek.to_dict(detailed=True), "Trek updated.")


@staff_bp.post("/treks/<int:trek_id>/start")
@staff_required
def start_trek(trek_id):
    trek, error = _assigned_trek(trek_id)
    if error:
        return error
    if trek.status not in (TrekStatus.OPEN, TrekStatus.CLOSED):
        return fail("Open bookings for this trek before marking it started.", 409)
    if trek.started_at:
        return fail("This trek has already been started.", 409)
    trek.started_at = utcnow()
    log_activity(
        g.current_user.id, "trek_started", "trek", trek.id, f"{trek.name} marked as started."
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(trek.to_dict(), "Trek marked as started.")


@staff_bp.post("/treks/<int:trek_id>/complete")
@staff_required
def complete_trek(trek_id):
    trek, error = _assigned_trek(trek_id)
    if error:
        return error
    if trek.status == TrekStatus.COMPLETED:
        return fail("This trek is already completed.", 409)
    if trek.status in (TrekStatus.PENDING, TrekStatus.APPROVED):
        return fail("Only an opened or closed trek can be completed.", 409)

    trek.status = TrekStatus.COMPLETED
    trek.completed_at = utcnow()
    if not trek.started_at:
        trek.started_at = trek.completed_at

    participants = Booking.query.filter_by(trek_id=trek.id, status=BookingStatus.BOOKED).all()
    for booking in participants:
        booking.status = BookingStatus.COMPLETED
        booking.completed_at = utcnow()
        notify(
            booking.user_id,
            "Trek completed",
            f"{trek.name} is marked complete. Your certificate of completion is in your history.",
            kind=NotificationKind.SYSTEM,
            link="/app/history",
        )

    log_activity(
        g.current_user.id,
        "trek_completed",
        "trek",
        trek.id,
        f"{trek.name} completed with {len(participants)} booking(s).",
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(trek.to_dict(), f"Trek completed. {len(participants)} participant(s) updated.")


@staff_bp.get("/treks/<int:trek_id>/participants")
@staff_required
def participants(trek_id):
    trek, error = _assigned_trek(trek_id)
    if error:
        return error
    bookings = (
        Booking.query.filter_by(trek_id=trek.id)
        .order_by(Booking.booking_date)
        .all()
    )
    active = [b for b in bookings if b.status == BookingStatus.BOOKED]
    return ok(
        {
            "trek": trek.to_dict(),
            "participants": [b.to_dict(include_user=True) for b in bookings],
            "summary": {
                "total": len(active),
                "seats": sum(b.seats for b in active),
                "checked_in": sum(1 for b in active if b.completed_at),
            },
        }
    )


@staff_bp.patch("/bookings/<int:booking_id>/cancel")
@staff_required
def remove_participant(booking_id):
    booking = db.session.get(Booking, booking_id)
    if booking is None:
        return fail("Booking not found.", 404)
    trek, error = _assigned_trek(booking.trek_id)
    if error:
        return error
    if booking.status != BookingStatus.BOOKED:
        return fail("Only active bookings can be removed.", 409)
    if trek.completed_at:
        return fail("This trek is already completed.", 409)

    reason = (request.get_json(silent=True) or {}).get("reason") or "Removed by trek staff"
    booking.status = BookingStatus.CANCELLED
    booking.cancelled_at = utcnow()
    booking.notes = str(reason)[:255]
    if booking.payment_status == PaymentStatus.PAID:
        booking.payment_status = PaymentStatus.REFUNDED
    trek.available_slots = min(trek.total_slots, trek.available_slots + booking.seats)

    notify(
        booking.user_id,
        "Booking removed by trek staff",
        f"Your booking {booking.reference()} for {trek.name} was cancelled by the trek leader: {reason}",
        kind=NotificationKind.BOOKING,
        link="/app/bookings",
    )
    log_activity(
        g.current_user.id,
        "participant_removed",
        "booking",
        booking.id,
        f"{g.current_user.name} removed {booking.user.name} from {trek.name}.",
    )
    db.session.commit()
    invalidate_trek_caches()
    return ok(booking.to_dict(), "Participant removed and seat released.")


@staff_bp.get("/profile")
@staff_required
def profile():
    data = g.current_user.to_dict()
    data["assigned_treks"] = [
        t.to_dict()
        for t in Trek.query.filter_by(assigned_staff_id=g.current_user.id)
        .order_by(Trek.start_date.desc())
        .all()
    ]
    return ok(data)
