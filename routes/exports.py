"""User-triggered CSV export endpoints (Celery batch job with inline fallback)."""

import os
import secrets

from flask import Blueprint, current_app, g, request, send_file

from constants import JobStatus, NotificationKind, Role
from extensions import db
from models import ExportJob, utcnow
from services.auth import authenticated, user_required
from services.exports import run_export_job
from services.jobs import dispatch
from services.notifications import notify
from services.responses import fail, ok

exports_bp = Blueprint("exports", __name__, url_prefix="/api/exports")


@exports_bp.post("/bookings")
@user_required
def request_export():
    user = g.current_user
    running = ExportJob.query.filter(
        ExportJob.user_id == user.id,
        ExportJob.status.in_([JobStatus.QUEUED, JobStatus.RUNNING]),
    ).first()
    if running:
        return ok(running.to_dict(), "An export is already queued or running. We will notify you when it is ready.", 202)

    token = secrets.token_urlsafe(18)
    job = ExportJob(token=token, user_id=user.id, status=JobStatus.QUEUED)
    db.session.add(job)
    notify(
        user.id,
        "Export started",
        "We are compiling your trekking history into a CSV. You will be notified when it is ready.",
        kind=NotificationKind.EXPORT,
        link="/app/bookings",
    )
    db.session.commit()

    result = dispatch("tasks.export_booking_csv", token)
    if not result["queued"]:
        run_export_job(token)
        db.session.refresh(job)
        return ok(
            job.to_dict(),
            "Export completed. Download your CSV below.",
            200,
        )

    return ok(job.to_dict(), "Export queued. We will notify you when it is ready.", 202)


@exports_bp.get("/jobs/<string:token>")
@authenticated
def export_status(token):
    job = ExportJob.query.filter_by(token=token).first()
    if job is None:
        return fail("Export job not found.", 404)
    if job.user_id != g.current_user.id and g.current_user.role != Role.ADMIN:
        return fail("You cannot view this export.", 403)
    return ok(job.to_dict())


@exports_bp.get("/jobs/<string:token>/download")
@authenticated
def download_export(token):
    job = ExportJob.query.filter_by(token=token).first()
    if job is None:
        return fail("Export job not found.", 404)
    if job.user_id != g.current_user.id and g.current_user.role != Role.ADMIN:
        return fail("You cannot download this export.", 403)
    if job.status != JobStatus.COMPLETED or not job.file_path:
        return fail("This export is not ready yet.", 409)

    path = os.path.abspath(job.file_path)
    export_dir = os.path.abspath(current_app.config["EXPORT_DIR"])
    if not path.startswith(export_dir) or not os.path.exists(path):
        return fail("Export file is no longer available. Please request a new export.", 410)

    return send_file(path, as_attachment=True, download_name=job.filename, mimetype="text/csv")


@exports_bp.get("/mine")
@user_required
def my_exports():
    jobs = (
        ExportJob.query.filter_by(user_id=g.current_user.id)
        .order_by(ExportJob.created_at.desc())
        .limit(10)
        .all()
    )
    return ok([job.to_dict() for job in jobs])


@exports_bp.get("/health")
def exports_health():
    return ok({"service": "exports", "time": utcnow().isoformat(), "requested_by": request.args.get("source", "ui")})
