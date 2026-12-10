"""Application configuration.

All values can be overridden through environment variables (see .env.example).
Sensible local-development defaults are provided so the app runs with a single
`python app.py` command during the viva.
"""

import os
from datetime import timedelta

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
INSTANCE_DIR = os.path.join(BASE_DIR, "instance")

try:  # Optional: a local .env keeps demo configuration out of the source tree.
    from dotenv import load_dotenv

    load_dotenv(os.path.join(BASE_DIR, ".env"))
except ImportError:  # pragma: no cover - python-dotenv is listed in requirements.txt
    pass


class Config:
    # --- Core -------------------------------------------------------------
    SECRET_KEY = os.getenv("SECRET_KEY", "tma-local-dev-secret-change-in-production")
    JSON_SORT_KEYS = False

    # --- Database ---------------------------------------------------------
    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL", "sqlite:///" + os.path.join(INSTANCE_DIR, "tma.sqlite3")
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}

    # --- Auth -------------------------------------------------------------
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "tma-jwt-dev-secret-change-in-production")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=int(os.getenv("JWT_EXPIRES_HOURS", "12")))
    ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@trailblaze.in")
    ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Admin@12345")
    ADMIN_NAME = os.getenv("ADMIN_NAME", "Aarav Menon")

    # --- Cache / Redis ----------------------------------------------------
    REDIS_URL = os.getenv("REDIS_URL", "redis://127.0.0.1:6379/0")
    CACHE_TTL_LISTING = int(os.getenv("CACHE_TTL_LISTING", "60"))
    CACHE_TTL_STATS = int(os.getenv("CACHE_TTL_STATS", "45"))
    CACHE_TTL_REFERENCE = int(os.getenv("CACHE_TTL_REFERENCE", "300"))

    # --- Celery -----------------------------------------------------------
    CELERY_BROKER_URL = os.getenv("CELERY_BROKER_URL", REDIS_URL)
    CELERY_RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND", REDIS_URL)
    TIMEZONE = os.getenv("APP_TIMEZONE", "Asia/Kolkata")

    # --- Mail -------------------------------------------------------------
    MAIL_HOST = os.getenv("MAIL_HOST", "")
    MAIL_PORT = int(os.getenv("MAIL_PORT", "587"))
    MAIL_USERNAME = os.getenv("MAIL_USERNAME", "")
    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD", "")
    MAIL_USE_TLS = os.getenv("MAIL_USE_TLS", "true").lower() == "true"
    MAIL_SENDER = os.getenv("MAIL_SENDER", "no-reply@trailblaze.in")
    GCHAT_WEBHOOK_URL = os.getenv("GCHAT_WEBHOOK_URL", "")

    # --- Misc -------------------------------------------------------------
    DEMO_SEED = os.getenv("DEMO_SEED", "true").lower() == "true"
    EXPORT_DIR = os.path.join(INSTANCE_DIR, "exports")
    MAIL_OUTBOX_DIR = os.path.join(INSTANCE_DIR, "mail_outbox")
    REPORT_DIR = os.path.join(INSTANCE_DIR, "reports")


class TestConfig(Config):
    TESTING = True
    ADMIN_EMAIL = "admin@trailblaze.in"
    ADMIN_PASSWORD = "Admin@12345"
    SQLALCHEMY_DATABASE_URI = "sqlite:///" + os.path.join(INSTANCE_DIR, "test_tma.sqlite3")
    JWT_SECRET_KEY = "test-jwt-secret-key-with-at-least-32-bytes"
    DEMO_SEED = False
    CACHE_TTL_LISTING = 1
    REDIS_URL = "redis://127.0.0.1:6379/15"
    # Tests must be deterministic even when a developer has Redis running:
    # point the broker at an unused port so jobs exercise the inline fallback.
    CELERY_BROKER_URL = "redis://127.0.0.1:6399/0"
    CELERY_RESULT_BACKEND = "redis://127.0.0.1:6399/0"
