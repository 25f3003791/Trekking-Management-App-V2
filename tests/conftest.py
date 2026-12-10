import os
import sys
from datetime import date, timedelta

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app
from config import TestConfig
from constants import TrekStatus
from extensions import db
from models import Trek
from seed import ensure_admin
from services.cache import cache


@pytest.fixture()
def app():
    application = create_app(TestConfig, bootstrap=False)
    with application.app_context():
        db.drop_all()
        db.create_all()
        ensure_admin(application)
        cache.invalidate("")
    yield application
    with application.app_context():
        db.session.remove()
        db.drop_all()
        cache.invalidate("")
    path = TestConfig.SQLALCHEMY_DATABASE_URI.replace("sqlite:///", "")
    if os.path.exists(path):
        try:
            os.remove(path)
        except OSError:
            pass


@pytest.fixture()
def client(app):
    return app.test_client()


def login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.get_json()
    return {"Authorization": "Bearer " + response.get_json()["data"]["token"]}


@pytest.fixture()
def admin_headers(client):
    return login(client, TestConfig.ADMIN_EMAIL, TestConfig.ADMIN_PASSWORD)


@pytest.fixture()
def trekker(client):
    response = client.post(
        "/api/auth/register",
        json={
            "name": "Meera Joshi",
            "email": "meera@example.com",
            "password": "Summit@2026",
            "phone": "+91 98765 43210",
        },
    )
    assert response.status_code == 201, response.get_json()
    payload = response.get_json()["data"]
    return {"user": payload["user"], "headers": {"Authorization": "Bearer " + payload["token"]}}


@pytest.fixture()
def staff(client, admin_headers):
    response = client.post(
        "/api/admin/staff",
        headers=admin_headers,
        json={
            "name": "Tashi Norbu",
            "email": "tashi@trailblaze.in",
            "password": "Leader@2026",
            "designation": "Senior Trek Leader",
            "experience_years": 6,
            "specialization": "High altitude",
        },
    )
    assert response.status_code == 201, response.get_json()
    payload = response.get_json()["data"]
    return {"user": payload, "headers": login(client, "tashi@trailblaze.in", "Leader@2026")}


def make_trek(app, **overrides):
    with app.app_context():
        values = dict(
            name="Test Ridge Walk",
            location="Manali, Himachal Pradesh",
            region="Pir Panjal",
            difficulty="moderate",
            duration_days=4,
            total_slots=12,
            available_slots=12,
            price=9500,
            start_date=date.today() + timedelta(days=20),
            end_date=date.today() + timedelta(days=23),
            status=TrekStatus.OPEN,
            description="A short test trek used by the automated suite.",
            meeting_point="Manali bus stand",
        )
        values.update(overrides)
        trek = Trek(**values)
        db.session.add(trek)
        db.session.commit()
        return trek.id
