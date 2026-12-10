"""Monthly activity report generation (admin email + on-screen preview)."""

import calendar
from datetime import date, datetime, timedelta

from sqlalchemy import func

from constants import BookingStatus, Role, TrekStatus
from extensions import db
from models import Booking, Trek, User


def month_bounds(month: str | None):
    """Resolve 'YYYY-MM' (default: previous month) to (start, end, label)."""
    if month:
        try:
            year, mon = [int(part) for part in month.split("-")[:2]]
            start = date(year, mon, 1)
        except (ValueError, IndexError):
            raise ValueError("Month must be in YYYY-MM format.")
    else:
        first_this_month = date.today().replace(day=1)
        start = (first_this_month - timedelta(days=1)).replace(day=1)
    end = start.replace(day=calendar.monthrange(start.year, start.month)[1])
    return start, end, start.strftime("%B %Y")


def collect_monthly_stats(start: date, end: date):
    trek_scope = Trek.query.filter(Trek.end_date >= start, Trek.end_date <= end)
    treks_conducted = trek_scope.filter(Trek.status == TrekStatus.COMPLETED).all()
    trek_ids = [t.id for t in treks_conducted]

    booking_scope = Booking.query.join(Trek, Trek.id == Booking.trek_id).filter(
        Trek.end_date >= start, Trek.end_date <= end
    )
    relevant = booking_scope.filter(Booking.status != BookingStatus.CANCELLED).all()
    participants = len({booking.user_id for booking in relevant})
    seats = sum(booking.seats for booking in relevant)
    revenue = sum(b.amount for b in relevant if b.payment_status == "paid")

    popular_rows = (
        db.session.query(
            Trek.name,
            Trek.location,
            func.count(Booking.id),
            func.count(func.distinct(Booking.user_id)),
            func.sum(Booking.seats),
        )
        .join(Booking, Booking.trek_id == Trek.id)
        .filter(
            Trek.end_date >= start,
            Trek.end_date <= end,
            Booking.status != BookingStatus.CANCELLED,
        )
        .group_by(Trek.id)
        .order_by(func.sum(Booking.seats).desc())
        .limit(5)
        .all()
    )

    difficulty = {}
    for trek in treks_conducted:
        difficulty[trek.difficulty] = difficulty.get(trek.difficulty, 0) + 1

    new_users = User.query.filter(
        Role.USER == User.role,
        User.created_at >= datetime.combine(start, datetime.min.time()),
        User.created_at <= datetime.combine(end, datetime.max.time()),
    ).count()

    capacity = sum(t.total_slots for t in treks_conducted)
    slots_sold = sum(t.seats_booked for t in treks_conducted)

    return {
        "month": start.strftime("%B %Y"),
        "month_key": start.strftime("%Y-%m"),
        "range": f"{start.strftime('%d %b %Y')} - {end.strftime('%d %b %Y')}",
        "treks_conducted": len(treks_conducted),
        "participants": int(participants),
        "seats": int(seats),
        "bookings": len(relevant),
        "revenue": int(revenue or 0),
        "new_trekkers": new_users,
        "occupancy": round((slots_sold / capacity) * 100) if capacity else 0,
        "difficulty": difficulty,
        "popular": [
            {
                "name": row[0],
                "location": row[1],
                "bookings": int(row[2]),
                "participants": int(row[3] or 0),
                "seats": int(row[4] or 0),
            }
            for row in popular_rows
        ],
        "treks": [
            {
                "name": t.name,
                "location": t.location,
                "dates": f"{t.start_date.strftime('%d %b')} - {t.end_date.strftime('%d %b')}",
                "participants": t.active_booking_count,
                "difficulty": t.difficulty,
            }
            for t in treks_conducted
        ],
        "generated_at": datetime.now().strftime("%d %b %Y, %H:%M"),
    }


def render_monthly_report_html(stats: dict, for_email: bool = True) -> str:
    popular_rows = "".join(
        f"""<tr>
              <td style="padding:10px 12px;border-bottom:1px solid #ece7de;">{item['name']}<br>
                  <span style="color:#8a8578;font-size:12px;">{item['location']}</span></td>
              <td style="padding:10px 12px;border-bottom:1px solid #ece7de;text-align:center;">{item['bookings']}</td>
              <td style="padding:10px 12px;border-bottom:1px solid #ece7de;text-align:center;">{item['participants']}</td>
            </tr>"""
        for item in stats["popular"]
    ) or """<tr><td colspan="3" style="padding:16px;color:#8a8578;">No treks were completed in this period.</td></tr>"""

    trek_rows = "".join(
        f"""<tr>
              <td style="padding:9px 12px;border-bottom:1px solid #ece7de;">{t['name']}</td>
              <td style="padding:9px 12px;border-bottom:1px solid #ece7de;">{t['location']}</td>
              <td style="padding:9px 12px;border-bottom:1px solid #ece7de;">{t['dates']}</td>
              <td style="padding:9px 12px;border-bottom:1px solid #ece7de;text-align:center;">{t['participants']}</td>
            </tr>"""
        for t in stats["treks"]
    ) or """<tr><td colspan="4" style="padding:16px;color:#8a8578;">No completed treks recorded.</td></tr>"""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Trailblaze monthly report - {stats['month']}</title>
</head>
<body style="margin:0;padding:0;background:#f4f0e8;font-family:Arial,Helvetica,sans-serif;color:#1d2a24;">
  <div style="max-width:720px;margin:0 auto;padding:28px 18px;">
    <div style="background:#123f33;border-radius:18px 18px 0 0;padding:28px 30px;color:#fdfaf3;">
      <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#d9b26a;">Trailblaze &middot; Activity report</div>
      <h1 style="margin:10px 0 4px;font-size:26px;">{stats['month']} in review</h1>
      <div style="color:#bcd3c8;font-size:13px;">{stats['range']} &middot; generated {stats['generated_at']}</div>
    </div>
    <div style="background:#ffffff;padding:26px 30px;border-radius:0 0 18px 18px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
        <tr>
          <td width="33%" style="padding:10px;background:#f7f3ea;border-radius:12px;text-align:center;">
            <div style="font-size:28px;font-weight:bold;color:#123f33;">{stats['treks_conducted']}</div>
            <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8a8578;">Treks conducted</div>
          </td>
          <td width="8"></td>
          <td width="33%" style="padding:10px;background:#f7f3ea;border-radius:12px;text-align:center;">
            <div style="font-size:28px;font-weight:bold;color:#123f33;">{stats['participants']}</div>
            <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8a8578;">Participants</div>
          </td>
          <td width="8"></td>
          <td width="33%" style="padding:10px;background:#f7f3ea;border-radius:12px;text-align:center;">
            <div style="font-size:28px;font-weight:bold;color:#123f33;">{stats['occupancy']}%</div>
            <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#8a8578;">Occupancy</div>
          </td>
        </tr>
      </table>

      <h2 style="font-size:16px;margin:0 0 10px;color:#123f33;">Popular treks</h2>
      <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13px;margin-bottom:24px;">
        <thead>
          <tr style="background:#f7f3ea;color:#6b6a60;font-size:11px;text-transform:uppercase;letter-spacing:1px;">
            <th align="left" style="padding:8px 12px;">Trek</th>
            <th style="padding:8px 12px;">Bookings</th>
            <th style="padding:8px 12px;">Participants</th>
          </tr>
        </thead>
        <tbody>{popular_rows}</tbody>
      </table>

      <h2 style="font-size:16px;margin:0 0 10px;color:#123f33;">Completed treks</h2>
      <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13px;margin-bottom:24px;">
        <thead>
          <tr style="background:#f7f3ea;color:#6b6a60;font-size:11px;text-transform:uppercase;letter-spacing:1px;">
            <th align="left" style="padding:8px 12px;">Trek</th>
            <th align="left" style="padding:8px 12px;">Location</th>
            <th align="left" style="padding:8px 12px;">Dates</th>
            <th style="padding:8px 12px;">Hikers</th>
          </tr>
        </thead>
        <tbody>{trek_rows}</tbody>
      </table>

      <table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;color:#4c554f;">
        <tr>
          <td style="padding:6px 0;">New trekkers onboarded</td><td align="right"><strong>{stats['new_trekkers']}</strong></td>
        </tr>
        <tr>
          <td style="padding:6px 0;">Booking revenue recorded</td><td align="right"><strong>&#8377;{stats['revenue']:,}</strong></td>
        </tr>
        <tr>
          <td style="padding:6px 0;">Total bookings</td><td align="right"><strong>{stats['bookings']}</strong></td>
        </tr>
        <tr>
          <td style="padding:6px 0;">Seats filled</td><td align="right"><strong>{stats['seats']}</strong></td>
        </tr>
      </table>

      <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #ece7de;font-size:11px;color:#8a8578;">
        This report is generated automatically on the first day of every month by the Trailblaze Celery beat schedule.
      </p>
    </div>
  </div>
</body>
</html>"""


def generate_monthly_report(month: str | None = None, send: bool = True):
    """Build, archive and (optionally) email the monthly report."""
    import os

    from flask import current_app

    from models import User
    from services.mailer import send_email

    start, end, label = month_bounds(month)
    stats = collect_monthly_stats(start, end)
    html = render_monthly_report_html(stats)

    report_dir = current_app.config["REPORT_DIR"]
    os.makedirs(report_dir, exist_ok=True)
    path = os.path.join(report_dir, f"monthly_report_{stats['month_key']}.html")
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(html)

    delivery = {"delivered": False, "reason": "not_sent"}
    admin = User.query.filter_by(role=Role.ADMIN).first()
    if send and admin:
        delivery = send_email(admin.email, f"Trailblaze monthly report - {label}", html)
    return stats, html, path, delivery
