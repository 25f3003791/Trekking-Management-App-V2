"""Booking endpoints for trekkers (create, list, cancel, history)."""

import secrets
from datetime import date

from flask import Blueprint, g, request
from sqlalchemy import func

from constants import BookingStatus, NotificationKind, PaymentStatus, TrekStatus
from extensions import db
from models import Booking, Trek, utcnow
from services.analytics import user_dashboard
from services.audit import invalidate_trek_caches, log_activity
from services.auth import user_required
from services.emails import booking_cancelled_html, booking_confirmation_html
from services.mailer import send_email
from services.notifications import notify
from services.responses import fail, ok, paginated
from services.validators import parse_int

bookings_bp = Blueprint("bookings", __name__, url_prefix="/api")
dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")

MAX_SEATS_PER_BOOKING = 4


def _payment_reference():
    return "PAY-" + secrets.token_hex(5).upper()


@bookings_bp.post("/bookings")
@user_required
def create_booking():
    user = g.current_user
    data = request.get_json(silent=True) or {}

    trek_id, error = parse_int(data.get("trek_id"), "Trek", 1, required=True)
    seats, seat_error = parse_int(data.get("seats", 1), "Seats", 1, MAX_SEATS_PER_BOOKING)
    if error:
        return fail(error, 422, {"trek_id": error})
    if seat_error:
        return fail(seat_error, 422, {"seats": seat_error})

    trek = db.session.get(Trek, trek_id)
    if trek is None:
        return fail("This trek is no longer available.", 404)

    if trek.status != TrekStatus.OPEN:
        return fail("Bookings are closed for this trek.", 409, code="trek_not_open")
    if trek.start_date < date.today():
        return fail("This trek has already started.", 409, code="trek_started")
    if trek.assigned_staff and trek.assigned_staff.status != "active":
        return fail("This trek is temporarily unavailable.", 409)

    existing = Booking.query.filter_by(
        user_id=user.id, trek_id=trek.id, status=BookingStatus.BOOKED
    ).first()
    if existing:
        return fail(
            "You already have a booking for this trek.",
            409,
            {"trek_id": f"Already booked ({existing.reference()})."},
            code="duplicate_booking",
        )

    # Atomic guard against overbooking under concurrent requests.
    updated = (
        db.session.query(Trek)
        .filter(
            Trek.id == trek.id,
            Trek.status == TrekStatus.OPEN,
            Trek.available_slots >= seats,
            Trek.start_date >= date.today(),
        )
        .update({Trek.available_slots: Trek.available_slots - seats}, synchronize_session=False)
    )
    if not updated:
        db.session.rollback()
        return fail(
            "Not enough slots left for this trek. Please choose a smaller group.",
            409,
            code="sold_out",
        )

    booking = Booking(
        user_id=user.id,
        trek_id=trek.id,
        seats=seats,
        status=BookingStatus.BOOKED,
        payment_status=PaymentStatus.PAID,
        amount=(trek.price or 0) * seats,
        payment_ref=_payment_reference(),
        notes=(data.get("notes") or "").strip()[:255] or None,
    )
    db.session.add(booking)
    db.session.flush()

    notify(
        user.id,
        "Booking confirmed",
        f"{booking.seats} seat(s) confirmed for {trek.name} on {trek.start_date.strftime('%d %b %Y')}.",
        kind=NotificationKind.BOOKING,
        link="/app/bookings",
    )
    log_activity(
        user.id,
        "booking_created",
        "booking",
        booking.id,
        f"{user.name} booked {booking.seats} seat(s) on {trek.name}.",
    )
    db.session.commit()

    send_email(
        user.email,
        f"Booking confirmed - {trek.name}",
        booking_confirmation_html(user, booking),
    )
    invalidate_trek_caches()

    return ok(booking.to_dict(), "Your seat is confirmed. Happy trails!", 201)


@bookings_bp.get("/bookings")
@user_required
def list_bookings():
    user = g.current_user
    try:
        page = max(1, int(request.args.get("page", 1)))
        per_page = min(max(int(request.args.get("per_page", 10)), 1), 50)
    except ValueError:
        return fail("Pagination parameters must be numbers.", 400)

    query = Booking.query.filter_by(user_id=user.id)
    status = (request.args.get("status") or "").lower()
    if status in BookingStatus.ALL:
        query = query.filter(Booking.status == status)
    if request.args.get("upcoming") == "1":
        query = query.join(Trek).filter(
            Booking.status == BookingStatus.BOOKED, Trek.start_date >= date.today()
        )

    total = query.count()
    items = (
        query.order_by(Booking.booking_date.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )
    return paginated([b.to_dict() for b in items], page, per_page, total, "Bookings loaded.")


@bookings_bp.get("/bookings/history")
@user_required
def booking_history():
    user = g.current_user
    bookings = (
        Booking.query.filter_by(user_id=user.id, status=BookingStatus.COMPLETED)
        .order_by(Booking.booking_date.desc())
        .all()
    )
    total_spent = sum(b.amount for b in bookings)
    return ok(
        {
            "items": [b.to_dict() for b in bookings],
            "summary": {
                "treks_completed": len(bookings),
                "total_spent": total_spent,
                "seats": sum(b.seats for b in bookings),
            },
        },
        "Trekking history loaded.",
    )


@bookings_bp.get("/bookings/<int:booking_id>")
@user_required
def get_booking(booking_id):
    booking = Booking.query.filter_by(id=booking_id, user_id=g.current_user.id).first()
    if booking is None:
        return fail("Booking not found.", 404)
    return ok(booking.to_dict())


@bookings_bp.patch("/bookings/<int:booking_id>/cancel")
@user_required
def cancel_booking(booking_id):
    user = g.current_user
    booking = Booking.query.filter_by(id=booking_id, user_id=user.id).first()
    if booking is None:
        return fail("Booking not found.", 404)
    if booking.status != BookingStatus.BOOKED:
        return fail("Only active bookings can be cancelled.", 409)
    if booking.trek is None:
        return fail("Trek not found.", 404)

    trek = booking.trek
    if trek.completed_at or trek.status == TrekStatus.COMPLETED:
        return fail("Completed treks cannot be cancelled.", 409)
    if trek.started_at:
        return fail("This trek has already started and can no longer be cancelled.", 409)

    trek.available_slots = min(trek.total_slots, trek.available_slots + booking.seats)
    booking.status = BookingStatus.CANCELLED
    refunded = booking.payment_status == PaymentStatus.PAID
    if refunded:
        booking.payment_status = PaymentStatus.REFUNDED
    booking.cancelled_at = utcnow()

    notify(
        user.id,
        "Booking cancelled",
        f"{booking.reference()} for {trek.name} was cancelled. {booking.seats} seat(s) released.",
        kind=NotificationKind.BOOKING,
        link="/app/bookings",
    )
    log_activity(
        user.id,
        "booking_cancelled",
        "booking",
        booking.id,
        f"{user.name} cancelled {booking.reference()} for {trek.name}.",
    )
    db.session.commit()

    send_email(
        user.email,
        f"Booking cancelled - {trek.name}",
        booking_cancelled_html(user, booking, refunded),
    )
    invalidate_trek_caches()
    return ok(booking.to_dict(), "Booking cancelled. Your refund is being processed.")


@dashboard_bp.get("/user")
@user_required
def user_dashboard_view():
    return ok(user_dashboard(g.current_user.id))


@dashboard_bp.get("/user/summary")
@user_required
def user_summary():
    user = g.current_user
    active = Booking.query.filter_by(user_id=user.id, status=BookingStatus.BOOKED).count()
    completed = Booking.query.filter_by(user_id=user.id, status=BookingStatus.COMPLETED).count()
    spent = (
        db.session.query(func.coalesce(func.sum(Booking.amount), 0))
        .filter(Booking.user_id == user.id, Booking.status != BookingStatus.CANCELLED)
        .scalar()
    )
    return ok({"active": active, "completed": completed, "spent": int(spent or 0)})
