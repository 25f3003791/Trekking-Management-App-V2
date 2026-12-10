"""In-app notification creation."""

from constants import NotificationKind
from extensions import db
from models import Notification


def notify(user_id, title, body="", kind=NotificationKind.SYSTEM, link=None, commit=False):
    notification = Notification(
        user_id=user_id, title=title[:140], body=body, kind=kind, link=link
    )
    db.session.add(notification)
    if commit:
        db.session.commit()
    return notification


def mark_read(user_id, notification_id=None):
    query = Notification.query.filter_by(user_id=user_id)
    if notification_id:
        query = query.filter_by(id=notification_id)
    updated = 0
    for item in query.filter_by(is_read=False).all():
        item.is_read = True
        updated += 1
    db.session.commit()
    return updated


def unread_count(user_id):
    return Notification.query.filter_by(user_id=user_id, is_read=False).count()
