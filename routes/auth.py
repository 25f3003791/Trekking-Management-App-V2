"""Authentication, profile and notification endpoints."""

from flask import Blueprint, g, request

from constants import AccountStatus, Role
from extensions import db
from models import Notification, Trek, User, utcnow
from services.auth import authenticated, issue_token, touch_login
from services.responses import fail, ok
from services.notifications import mark_read, unread_count
from services.validators import (
    validate_email,
    validate_name,
    validate_password,
    validate_phone,
    validate_user_profile,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    errors = {}
    for field, message in (
        ("name", validate_name(name)),
        ("email", validate_email(email)),
        ("password", validate_password(password)),
        ("phone", validate_phone(data.get("phone"))),
    ):
        if message:
            errors[field] = message

    city = (data.get("city") or "").strip()
    if len(city) > 80:
        errors["city"] = "City cannot exceed 80 characters."

    if not errors and User.query.filter(db.func.lower(User.email) == email).first():
        errors["email"] = "An account with this email already exists."

    if errors:
        return fail("Please correct the highlighted fields.", 422, errors)

    user = User(
        name=name,
        email=email,
        role=Role.USER,
        phone=(data.get("phone") or "").strip() or None,
        city=city or None,
        status=AccountStatus.ACTIVE,
    )
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    return ok(
        {"token": issue_token(user), "user": user.to_dict()},
        "Welcome to Trailblaze! Your account is ready.",
        201,
    )


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not email or not password:
        return fail("Email and password are required.", 422, {"email": "Required", "password": "Required"})

    user = User.query.filter(db.func.lower(User.email) == email).first()
    if user is None or not user.check_password(password):
        return fail("Invalid email or password.", 401, code="invalid_credentials")
    if user.status == AccountStatus.BLACKLISTED:
        return fail("This account has been blacklisted by the administrator.", 403, code="blacklisted")
    if user.status == AccountStatus.INACTIVE:
        return fail("This account is deactivated. Please contact the administrator.", 403, code="inactive")

    touch_login(user)
    db.session.commit()
    return ok(
        {"token": issue_token(user), "user": user.to_dict()},
        f"Welcome back, {user.first_name}.",
    )


@auth_bp.get("/me")
@authenticated
def me():
    user = g.current_user
    payload = user.to_dict()
    payload["unread_notifications"] = unread_count(user.id)
    if user.role == Role.STAFF:
        payload["assigned_trek_count"] = Trek.query.filter_by(assigned_staff_id=user.id).count()
    return ok(payload)


@auth_bp.put("/profile")
@authenticated
def update_profile():
    user = g.current_user
    data = request.get_json(silent=True) or {}
    values, errors = validate_user_profile(data)

    if "email" in data:
        email = (data.get("email") or "").strip().lower()
        message = validate_email(email)
        if message:
            errors["email"] = message
        elif email != user.email and User.query.filter(db.func.lower(User.email) == email).first():
            errors["email"] = "This email is already in use."
        else:
            values["email"] = email

    if errors:
        return fail("Please correct the highlighted fields.", 422, errors)

    for key, value in values.items():
        setattr(user, key, value)
    db.session.commit()
    return ok(user.to_dict(), "Profile updated successfully.")


@auth_bp.post("/change-password")
@authenticated
def change_password():
    user = g.current_user
    data = request.get_json(silent=True) or {}
    current = data.get("current_password") or ""
    new_password = data.get("new_password") or ""

    if not user.check_password(current):
        return fail("Current password is incorrect.", 422, {"current_password": "Incorrect password."})
    message = validate_password(new_password)
    if message:
        return fail(message, 422, {"new_password": message})
    if new_password == current:
        return fail("New password must be different from the current password.", 422)

    user.set_password(new_password)
    db.session.commit()
    return ok(None, "Password changed successfully.")


@auth_bp.post("/logout")
@authenticated
def logout():
    return ok(None, "Signed out.")


@notifications_bp.get("")
@authenticated
def list_notifications():
    try:
        limit = min(max(int(request.args.get("limit", 20)), 1), 50)
    except (TypeError, ValueError):
        limit = 20
    query = Notification.query.filter_by(user_id=g.current_user.id).order_by(
        Notification.created_at.desc()
    )
    if request.args.get("unread") in ("1", "true"):
        query = query.filter_by(is_read=False)
    items = query.limit(limit).all()
    return ok(
        [n.to_dict() for n in items],
        meta={"unread": unread_count(g.current_user.id)},
    )


@notifications_bp.post("/read")
@authenticated
def read_notifications():
    data = request.get_json(silent=True) or {}
    updated = mark_read(g.current_user.id, data.get("id"))
    return ok({"updated": updated}, "Notifications marked as read.")


@notifications_bp.patch("/<int:notification_id>/read")
@authenticated
def read_one_notification(notification_id):
    """Mark a single notification as read (used by the bell dropdown)."""
    notification = Notification.query.filter_by(
        id=notification_id, user_id=g.current_user.id
    ).first()
    if notification is None:
        return fail("Notification not found.", 404)
    updated = mark_read(g.current_user.id, notification_id)
    return ok({"updated": updated}, "Notification marked as read.")


@notifications_bp.get("/unread-count")
@authenticated
def unread():
    return ok({"count": unread_count(g.current_user.id)})
