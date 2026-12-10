"""Cache invalidation + audit trail helpers."""

from extensions import db
from models import ActivityLog
from services.cache import cache


def invalidate_trek_caches():
    cache.invalidate("treks:", "stats:", "filters:")
    cache.delete("stats:landing")


def log_activity(actor_id, action, entity_type=None, entity_id=None, description=None):
    db.session.add(
        ActivityLog(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            description=description,
        )
    )
