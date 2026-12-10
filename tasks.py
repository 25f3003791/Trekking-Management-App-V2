"""Celery application and scheduled jobs.

Run the worker and the beat scheduler (two terminals):

    celery -A tasks.celery worker -l info
    celery -A tasks.celery beat -l info

Schedules (Asia/Kolkata):
    * daily reminders       - every day at 08:00
    * monthly activity mail - 1st of every month at 09:00
"""

import os
import sys
from datetime import date

from celery import Celery
from celery.schedules import crontab

# Celery can be launched from any working directory (systemd, launchd, a
# supervisor, or `celery -A tasks.celery`); make the project package root
# importable inside worker processes as well as in the web process.
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)


def _ensure_project_path():
    """Re-add the project root inside worker task execution.

    Some process managers launch Celery with a sanitised sys.path; adding the
    path at import time is not always enough once the worker starts executing
    tasks in a child process.
    """
    if BASE_DIR not in sys.path:
        sys.path.insert(0, BASE_DIR)


from config import Config

celery = Celery(
    "trailblaze",
    broker=Config.CELERY_BROKER_URL,
    backend=Config.CELERY_RESULT_BACKEND,
)

celery.conf.update(
    timezone=Config.TIMEZONE,
    enable_utc=False,
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    result_expires=3600,
    broker_connection_retry_on_startup=True,
    task_track_started=True,
    worker_hijack_root_logger=False,
)

celery.conf.beat_schedule = {
    "daily-trek-reminders": {
        "task": "tasks.send_daily_reminders",
        "schedule": crontab(hour=8, minute=0),
    },
    "monthly-activity-report": {
        "task": "tasks.send_monthly_report",
        "schedule": crontab(hour=9, minute=0, day_of_month=1),
    },
}

_flask_app = None


def get_flask_app():
    """Create (once per process) a Flask app for database access inside tasks."""
    _ensure_project_path()
    from flask import current_app, has_app_context

    if has_app_context():
        return current_app._get_current_object()

    global _flask_app
    if _flask_app is None:
        from app import create_app

        _flask_app = create_app(bootstrap=False)
    return _flask_app


@celery.task(name="tasks.send_daily_reminders")
def send_daily_reminders(days_ahead: int = 7):
    _ensure_project_path()
    from services.reminders import run_daily_reminders

    with get_flask_app().app_context():
        result = run_daily_reminders(days_ahead)
        print(f"[celery] daily reminders: {result}")
        return result


@celery.task(name="tasks.send_monthly_report")
def send_monthly_report(month: str | None = None):
    _ensure_project_path()
    from extensions import db
    from models import ActivityLog, User
    from services.report_builder import generate_monthly_report

    app = get_flask_app()
    with app.app_context():
        stats, _html, path, delivery = generate_monthly_report(
            month or os.getenv("REPORT_MONTH"), send=True
        )
        admin = User.query.filter_by(role="admin").first()
        if admin:
            db.session.add(
                ActivityLog(
                    actor_id=admin.id,
                    action="report_sent",
                    entity_type="report",
                    description=f"Monthly activity report for {stats['month']} emailed to admin.",
                )
            )
            db.session.commit()
        print(f"[celery] monthly report {stats['month']} -> {path} ({delivery})")
        return {"month": stats["month"], "file": path, "delivered": delivery.get("delivered")}


@celery.task(name="tasks.export_booking_csv")
def export_booking_csv(token: str):
    _ensure_project_path()
    from services.exports import run_export_job

    with get_flask_app().app_context():
        result = run_export_job(token)
        print(f"[celery] export {token}: {result}")
        return result


@celery.task(name="tasks.healthcheck")
def healthcheck():
    return {"status": "ok", "date": date.today().isoformat()}
