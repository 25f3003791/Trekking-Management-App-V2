"""Queue helpers with a synchronous fallback for environments without Redis.

The demo must never dead-end: if Celery/Redis is not running, exports still
complete in-process and scheduling endpoints return a clear, honest message.
"""

import logging

from flask import current_app
from redis import Redis
from redis.exceptions import RedisError

from services.cache import cache

logger = logging.getLogger(__name__)


def broker_available() -> bool:
    if not cache.connected:
        return False
    try:
        client = Redis.from_url(
            current_app.config["CELERY_BROKER_URL"],
            socket_connect_timeout=0.5,
            socket_timeout=0.8,
        )
        client.ping()
        return True
    except (RedisError, OSError, ValueError):
        return False


def dispatch(task_name: str, *args) -> dict:
    """Publish a Celery task. Returns {"queued": bool, "mode": "celery"|"inline"}."""
    if not broker_available():
        return {"queued": False, "mode": "inline", "reason": "Redis/Celery broker unreachable"}
    try:
        from tasks import celery

        celery.send_task(task_name, args=list(args))
        return {"queued": True, "mode": "celery"}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Unable to queue %s: %s", task_name, exc)
        return {"queued": False, "mode": "inline", "reason": str(exc)}
