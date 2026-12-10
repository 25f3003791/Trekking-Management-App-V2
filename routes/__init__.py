"""Blueprint registration."""

from routes.admin import admin_bp
from routes.auth import auth_bp, notifications_bp
from routes.bookings import bookings_bp, dashboard_bp
from routes.exports import exports_bp
from routes.staff import staff_bp
from routes.treks import meta_bp, treks_bp

BLUEPRINTS = (
    auth_bp,
    notifications_bp,
    treks_bp,
    meta_bp,
    bookings_bp,
    dashboard_bp,
    staff_bp,
    admin_bp,
    exports_bp,
)


def register_blueprints(app):
    for blueprint in BLUEPRINTS:
        app.register_blueprint(blueprint)
