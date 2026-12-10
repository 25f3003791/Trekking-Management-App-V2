"""Celery task functions are importable and execute correctly inline."""

from datetime import date, timedelta

from tests.conftest import make_trek


def test_tasks_run_inline(app, client, trekker):
    with app.app_context():
        from constants import NotificationKind
        from models import Notification
        from tasks import healthcheck, send_daily_reminders

        assert healthcheck()["status"] == "ok"
        trek_id = make_trek(
            app,
            start_date=date.today() + timedelta(days=2),
            end_date=date.today() + timedelta(days=5),
        )
        booked = client.post(
            "/api/bookings",
            headers=trekker["headers"],
            json={"trek_id": trek_id, "seats": 1},
        )
        assert booked.status_code == 201, booked.get_json()

        result = send_daily_reminders()
        assert result["treks"] >= 1
        assert result["reminders"] >= 1
        assert result["emails"] >= 1
        assert (
            Notification.query.filter_by(
                user_id=trekker["user"]["id"], kind=NotificationKind.REMINDER
            ).count()
            >= 1
        )
