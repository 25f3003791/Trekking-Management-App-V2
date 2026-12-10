"""Trailblaze - Trekking Management Application (TMA V2).

A single-command Flask + Vue application. `python app.py` creates the SQLite
schema, seeds the single admin and a rich demo dataset, then serves both the
JSON API and the Vue single-page application.
"""

import os

from flask import Flask, jsonify, render_template, request
from werkzeug.exceptions import HTTPException

import config as config_module
from config import Config, INSTANCE_DIR
from extensions import db, jwt
from routes import register_blueprints
from seed import ensure_admin, seed_demo_data
from services.cache import cache
from services.responses import fail

APP_VERSION = "2.0.0"


def create_app(config_object=Config, bootstrap=True):
    app = Flask(__name__, static_folder="static", template_folder="templates")
    app.config.from_object(config_object)
    app.json.ensure_ascii = False
    app.json.sort_keys = False

    for directory in (
        INSTANCE_DIR,
        app.config["EXPORT_DIR"],
        app.config["MAIL_OUTBOX_DIR"],
        app.config["REPORT_DIR"],
    ):
        os.makedirs(directory, exist_ok=True)

    db.init_app(app)
    jwt.init_app(app)
    cache.init_app(app)
    register_blueprints(app)
    _register_jwt_callbacks()
    _register_error_handlers(app)
    _register_spa_routes(app)
    _register_cli(app)

    @app.after_request
    def security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if request.path.startswith("/api/"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    if bootstrap:
        with app.app_context():
            db.create_all()
            ensure_admin(app)
            if app.config.get("DEMO_SEED", True):
                seed_demo_data(app)

    return app


def _register_jwt_callbacks():
    @jwt.unauthorized_loader
    def missing_token(reason):
        return fail("Please sign in to continue.", 401, code="auth_required")

    @jwt.invalid_token_loader
    def invalid_token(reason):
        return fail("Your session is invalid. Please sign in again.", 401, code="invalid_token")

    @jwt.expired_token_loader
    def expired_token(header, payload):
        return fail("Your session has expired. Please sign in again.", 401, code="token_expired")

    @jwt.revoked_token_loader
    def revoked_token(header, payload):
        return fail("This session has been revoked.", 401, code="token_revoked")


def _register_error_handlers(app):
    @app.errorhandler(HTTPException)
    def http_error(error):
        if request.path.startswith("/api/"):
            return fail(error.description or error.name, error.code or 500)
        if error.code == 404:
            return render_template("index.html", app_name="Trailblaze", version=APP_VERSION), 404
        return error

    @app.errorhandler(Exception)
    def unhandled_error(error):
        db.session.rollback()
        app.logger.exception("Unhandled error on %s %s", request.method, request.path)
        if request.path.startswith("/api/"):
            return fail("Something went wrong on our side. Please try again.", 500)
        return (
            "<h1>Something went wrong</h1><p>Please retry, or return to the <a href='/'>home page</a>.</p>",
            500,
        )


def _register_spa_routes(app):
    @app.get("/sw.js")
    def service_worker():
        """Serve the PWA service worker from the root scope."""
        response = app.send_static_file("sw.js")
        response.headers["Service-Worker-Allowed"] = "/"
        response.headers["Cache-Control"] = "no-cache"
        return response

    @app.get("/")
    def index():
        return render_template("index.html", app_name="Trailblaze", version=APP_VERSION)

    @app.get("/<path:path>")
    def spa_fallback(path):
        """Client-side routing fallback; the API and static files are registered separately."""
        if path.startswith(("api/", "static/")):
            return jsonify({"success": False, "message": "Not found.", "data": None, "errors": None}), 404
        return render_template("index.html", app_name="Trailblaze", version=APP_VERSION)


def _register_cli(app):
    @app.cli.command("init-db")
    def init_db():
        """Create all tables and ensure the single admin account exists."""
        db.create_all()
        ensure_admin(app)
        print("Database ready.")

    @app.cli.command("seed-demo")
    def seed_demo():
        """Load the demo dataset (safe to run repeatedly)."""
        db.create_all()
        ensure_admin(app)
        created = seed_demo_data(app)
        print("Demo data seeded." if created else "Demo data already present.")

    @app.cli.command("reset-db")
    def reset_db():
        """Drop every table and rebuild the schema, admin and demo data."""
        db.drop_all()
        db.create_all()
        ensure_admin(app)
        seed_demo_data(app)
        print("Database reset with fresh demo data.")


app = create_app()


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    print("\n  Trailblaze is running  ->  http://127.0.0.1:%d\n" % port)
    app.run(host="127.0.0.1", port=port, debug=debug)
