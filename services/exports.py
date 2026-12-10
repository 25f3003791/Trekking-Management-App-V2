"""CSV export of a trekker's booking history (runs inside a Celery worker)."""

import csv
import os
from datetime import datetime

from flask import current_app

from constants import JobStatus, NotificationKind
from extensions import db
from models import Booking, ExportJob, utcnow
from services.mailer import send_email
from services.notifications import notify

CSV_HEADERS = [
    "Booking ID",
    "User ID",
    "Trek Name",
    "Location",
    "Difficulty",
    "Booking Status",
    "Booking Date",
    "Trek Start Date",
    "Trek End Date",
    "Seats",
    "Amount (INR)",
    "Payment Status",
]


def _email_html(user, filename, count):
    return f"""
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f4f0e8;padding:30px;">
      <div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;overflow:hidden;">
        <div style="background:#123f33;color:#fdfaf3;padding:24px 28px;">
          <div style="font-size:11px;letter-spacing:3px;color:#d9b26a;">TRAILBLAZE</div>
          <h2 style="margin:8px 0 0;font-size:22px;">Your trekking history is ready</h2>
        </div>
        <div style="padding:24px 28px;color:#243b31;font-size:14px;line-height:1.6;">
          <p>Hi {user.first_name},</p>
          <p>Your booking history export has been generated successfully.
             It contains <strong>{count}</strong> booking record(s).</p>
          <p style="background:#f7f3ea;border-radius:10px;padding:12px 14px;font-family:monospace;font-size:12px;">
            {filename}
          </p>
          <p>You can download it any time from <strong>My bookings &rarr; Export history</strong> on your dashboard.</p>
          <p style="color:#8a8578;font-size:12px;">This is an automated message from Trailblaze.</p>
        </div>
      </div>
    </div>"""


def run_export_job(token: str) -> dict:
    """Build the CSV, persist it, notify the user and email an alert."""
    job = ExportJob.query.filter_by(token=token).first()
    if job is None:
        return {"ok": False, "error": "export job not found"}

    job.status = JobStatus.RUNNING
    db.session.commit()

    try:
        export_dir = current_app.config["EXPORT_DIR"]
        os.makedirs(export_dir, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        filename = f"trekking_history_{job.user_id}_{stamp}.csv"
        path = os.path.join(export_dir, filename)

        bookings = (
            Booking.query.filter_by(user_id=job.user_id)
            .order_by(Booking.booking_date.desc())
            .all()
        )

        with open(path, "w", newline="", encoding="utf-8-sig") as handle:
            writer = csv.writer(handle)
            writer.writerow(CSV_HEADERS)
            for booking in bookings:
                trek = booking.trek
                writer.writerow(
                    [
                        booking.reference(),
                        booking.user_id,
                        trek.name if trek else "",
                        trek.location if trek else "",
                        (trek.difficulty if trek else ""),
                        booking.status.capitalize() if booking.status else "",
                        booking.booking_date.strftime("%Y-%m-%d") if booking.booking_date else "",
                        trek.start_date.isoformat() if trek and trek.start_date else "",
                        trek.end_date.isoformat() if trek and trek.end_date else "",
                        booking.seats,
                        booking.amount,
                        booking.payment_status,
                    ]
                )

        job.status = JobStatus.COMPLETED
        job.filename = filename
        job.file_path = path
        job.row_count = len(bookings)
        job.completed_at = utcnow()
        job.error = None

        notify(
            job.user_id,
            "Your trekking history is ready",
            f"{len(bookings)} booking record(s) exported to CSV. Download it from your bookings page.",
            kind=NotificationKind.EXPORT,
            link="/app/bookings",
        )
        if job.user:
            send_email(
                job.user.email,
                "Your Trailblaze trekking history (CSV)",
                _email_html(job.user, filename, len(bookings)),
            )
        db.session.commit()
        return {"ok": True, "rows": len(bookings), "file": filename}
    except Exception as exc:  # noqa: BLE001 - task must record failure for the UI
        db.session.rollback()
        job = ExportJob.query.filter_by(token=token).first()
        if job:
            job.status = JobStatus.FAILED
            job.error = str(exc)[:280]
            job.completed_at = utcnow()
            notify(
                job.user_id,
                "Export could not be completed",
                "Something went wrong while generating your CSV. Please try again.",
                kind=NotificationKind.EXPORT,
            )
            db.session.commit()
        return {"ok": False, "error": str(exc)}
