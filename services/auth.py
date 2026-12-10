"""Authentication / authorisation helpers built on Flask-JWT-Extended."""

from functools import wraps

from flask import g
from flask_jwt_extended import create_access_token, get_jwt_identity, verify_jwt_in_request

from constants import AccountStatus, Role
from extensions import db
from models import User, utcnow
from services.responses import fail


def issue_token(user: User) -> str:
    return create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role, "name": user.name, "email": user.email},
    )


def load_user_from_token():
    """Resolve the JWT identity to a live user, or return (None, error_response)."""
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return None, fail("Invalid token identity.", 401, code="invalid_token")
    user = db.session.get(User, user_id)
    if user is None:
        return None, fail("Account no longer exists.", 401, code="unknown_user")
    if user.status == AccountStatus.BLACKLISTED:
        return None, fail("This account has been blacklisted. Contact the administrator.", 403, code="blacklisted")
    if user.status == AccountStatus.INACTIVE:
        return None, fail("This account is deactivated. Contact the administrator.", 403, code="inactive")
    return user, None


def roles_required(*roles):
    """Protect a route for one or more roles and expose `g.current_user`."""

    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user, error = load_user_from_token()
            if error:
                return error
            if roles and user.role not in roles:
                return fail(
                    "You do not have permission to perform this action.",
                    403,
                    code="forbidden",
                )
            g.current_user = user
            return view(*args, **kwargs)

        return wrapper

    return decorator


def optional_user():
    """Return the authenticated user if a valid token is supplied, else None."""
    try:
        verify_jwt_in_request(optional=True)
        user, _ = load_user_from_token()
        return user
    except Exception:  # noqa: BLE001 - invalid/expired tokens mean anonymous
        return None


def touch_login(user: User) -> None:
    user.last_login_at = utcnow()


# Convenience decorators used by blueprints.
admin_required = roles_required(Role.ADMIN)
staff_required = roles_required(Role.STAFF)
user_required = roles_required(Role.USER)
authenticated = roles_required(Role.ADMIN, Role.STAFF, Role.USER)
