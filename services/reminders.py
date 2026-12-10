"""Daily trek reminder logic (invoked by Celery beat or the admin trigger)."""

from datetime import date, datetime, timedelta

from constants import BookingStatus, NotificationKind, TrekStatus
from extensions import db
from models import Booking, Notification, Trek
from services.mailer import send_chat_message, send_email


def _reminder_html(user, trek):
    return f"""
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f4f0e8;padding:30px;">
      <div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;overflow:hidden;">
        <div style="background:#123f33;color:#fdfaf3;padding:26px 28px;">
          <div style="font-size:11px;letter-spacing:3px;color:#d9b26a;">UPCOMING TREK</div>
          <h2 style="margin:8px 0 4px;font-size:24px;">{trek.name}</h2>
          <div style="color:#bcd3c8;font-size:13px;">{trek.location} &middot; starts {trek.start_date.strftime('%d %b %Y')}</div>
        </div>
        <div style="padding:24px 28px;color:#243b31;font-size:14px;line-height:1.7;">
          <p>Hi {user.first_name},</p>
          <p>Your trek begins in <strong>{max(0, (trek.start_date - date.today()).days)} day(s)</strong>.
             Please review the essentials below before you travel.</p>
          <ul>
            <li><strong>Reporting point:</strong> {trek.meeting_point or 'Shared by your trek leader'}</li>
            <li><strong>Duration:</strong> {trek.duration_days} days</li>
            <li><strong>Trek leader:</strong> {trek.assigned_staff.name if trek.assigned_staff else 'To be assigned'}</li>
            <li><strong>Difficulty:</strong> {trek.difficulty.title()}</li>
          </ul>
          <p>Carry valid ID, layered clothing, 2L water and your personal medication. Arrive at least 30 minutes early.</p>
          <p style="color:#8a8578;font-size:12px;">Trailblaze &middot; automated daily reminder</p>
        </div>
      </div>
    </div>"""


def run_daily_reminders(days_ahead: int = 7) -> dict:
    today = date.today()
    window_end = today + timedelta(days=days_ahead)

    treks = (
        Trek.query.filter(
            Trek.status.in_([TrekStatus.OPEN, TrekStatus.APPROVED, TrekStatus.CLOSED]),
            Trek.start_date >= today,
            Trek.start_date <= window_end,
        )
        .order_by(Trek.start_date)
        .all()
    )

    emails_sent = 0
    reminders_created = 0
    recipients = set()

    for trek in treks:
        bookings = Booking.query.filter_by(trek_id=trek.id, status=BookingStatus.BOOKED).all()
        for booking in bookings:
            user = booking.user
            if not user or not user.is_active_account:
                continue
            already = Notification.query.filter(
                Notification.user_id == user.id,
                Notification.kind == NotificationKind.REMINDER,
                Notification.created_at >= datetime.combine(today, datetime.min.time()),
                Notification.body.like(f"%{trek.name}%"),
            ).first()
            if already:
                continue
            reminder = Notification(
                user_id=user.id,
                title=f"Trek reminder: {trek.name}",
                body=f"{trek.name} in {trek.location} starts on {trek.start_date.strftime('%d %b %Y')}.",
                kind=NotificationKind.REMINDER,
                link="/app/bookings",
            )
            db.session.add(reminder)
            reminders_created += 1
            send_email(user.email, f"Reminder: {trek.name} starts soon", _reminder_html(user, trek))
            emails_sent += 1
            recipients.add(user.email)

    db.session.commit()
    chat = send_chat_message(
        f"Trailblaze daily digest: {len(treks)} upcoming trek(s), {reminders_created} reminder(s) queued."
    )
    return {
        "treks": len(treks),
        "reminders": reminders_created,
        "emails": emails_sent,
        "recipients": len(recipients),
        "chat": chat,
        "ran_at": datetime.now().isoformat(timespec="seconds"),
    }
