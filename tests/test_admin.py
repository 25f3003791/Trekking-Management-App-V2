"""Admin CRUD, approval workflow, staff lifecycle and reporting endpoints."""

from datetime import date, timedelta

from tests.conftest import make_trek


def test_dashboard_and_search(client, admin_headers):
    dash = client.get("/api/admin/dashboard", headers=admin_headers)
    assert dash.status_code == 200
    data = dash.get_json()["data"]
    assert {"cards", "status_counts", "monthly", "popular", "recent_activity"} <= set(data)

    search = client.get("/api/admin/search?q=a", headers=admin_headers)
    assert search.status_code == 200
    assert "treks" in search.get_json()["data"]


def test_trek_crud_and_workflow(client, app, admin_headers, staff):
    payload = {
        "name": "Chandrashila Winter Ascent",
        "location": "Ukhimath, Uttarakhand",
        "region": "Garhwal Himalaya",
        "difficulty": "moderate",
        "duration_days": 5,
        "total_slots": 16,
        "price": 14500,
        "start_date": str(date.today() + timedelta(days=40)),
        "end_date": str(date.today() + timedelta(days=44)),
        "meeting_point": "Rishikesh bus stand",
        "description": "A snow climb to the Chandrashila summit.",
        "highlights": "Sunrise from the summit\nTungnath temple visit",
    }
    created = client.post("/api/admin/treks", headers=admin_headers, json=payload)
    assert created.status_code == 201, created.get_json()
    trek = created.get_json()["data"]
    assert trek["status"] == "pending"
    assert trek["available_slots"] == 16
    trek_id = trek["id"]

    invalid = client.post("/api/admin/treks", headers=admin_headers, json={"name": "", "price": -5})
    assert invalid.status_code == 422
    assert {"name", "price"} <= set(invalid.get_json()["errors"])

    approved = client.patch(
        f"/api/admin/treks/{trek_id}/status", headers=admin_headers, json={"status": "approved"}
    )
    assert approved.status_code == 200
    opened = client.patch(
        f"/api/admin/treks/{trek_id}/status", headers=admin_headers, json={"status": "open"}
    )
    assert opened.status_code == 200

    assigned = client.post(
        f"/api/admin/treks/{trek_id}/assign-staff",
        headers=admin_headers,
        json={"staff_id": staff["user"]["id"]},
    )
    assert assigned.status_code == 200
    assert assigned.get_json()["data"]["staff"]["id"] == staff["user"]["id"]

    unassigned = client.put(
        f"/api/admin/treks/{trek_id}",
        headers=admin_headers,
        json={"assigned_staff_id": None},
    )
    assert unassigned.status_code == 200
    assert unassigned.get_json()["data"]["staff"] is None

    public = client.get("/api/treks")
    assert public.status_code == 200
    assert any(t["id"] == trek_id for t in public.get_json()["data"])

    updated = client.put(
        f"/api/admin/treks/{trek_id}",
        headers=admin_headers,
        json={"price": 15000, "total_slots": 18},
    )
    assert updated.status_code == 200
    assert updated.get_json()["data"]["price"] == 15000
    assert updated.get_json()["data"]["available_slots"] == 18

    participants = client.get(f"/api/admin/treks/{trek_id}/participants", headers=admin_headers)
    assert participants.status_code == 200

    deleted = client.delete(f"/api/admin/treks/{trek_id}", headers=admin_headers)
    assert deleted.status_code == 200


def test_trek_status_guards(client, app, admin_headers):
    trek_id = make_trek(app, status="pending")
    invalid = client.patch(
        f"/api/admin/treks/{trek_id}/status", headers=admin_headers, json={"status": "bogus"}
    )
    assert invalid.status_code == 422
    direct = client.patch(
        f"/api/admin/treks/{trek_id}/status", headers=admin_headers, json={"status": "open"}
    )
    assert direct.status_code in (200, 409)


def test_staff_lifecycle_and_guards(client, admin_headers, staff):
    headers = staff["headers"]
    assert client.get("/api/staff/dashboard", headers=headers).status_code == 200
    assert client.get("/api/admin/dashboard", headers=headers).status_code == 403

    by_id = client.get(f"/api/admin/staff?q={staff['user']['id']}", headers=admin_headers)
    assert by_id.status_code == 200
    assert any(member["id"] == staff["user"]["id"] for member in by_id.get_json()["data"])

    duplicate = client.post(
        "/api/admin/staff",
        headers=admin_headers,
        json={"name": "Duplicate", "email": "tashi@trailblaze.in", "password": "Leader@2026"},
    )
    assert duplicate.status_code == 422

    updated = client.put(
        f"/api/admin/staff/{staff['user']['id']}",
        headers=admin_headers,
        json={"designation": "Expedition Lead", "experience_years": 8},
    )
    assert updated.status_code == 200
    assert updated.get_json()["data"]["staff_profile"]["designation"] == "Expedition Lead"

    deactivated = client.patch(
        f"/api/admin/staff/{staff['user']['id']}/status",
        headers=admin_headers,
        json={"status": "inactive"},
    )
    assert deactivated.status_code == 200
    assert client.post(
        "/api/auth/login", json={"email": "tashi@trailblaze.in", "password": "Leader@2026"}
    ).status_code == 403

    reactivated = client.patch(
        f"/api/admin/staff/{staff['user']['id']}/status",
        headers=admin_headers,
        json={"status": "active"},
    )
    assert reactivated.status_code == 200


def test_user_moderation(client, admin_headers, trekker):
    user_id = trekker["user"]["id"]
    listing = client.get("/api/admin/users?role=user", headers=admin_headers)
    assert listing.status_code == 200
    assert any(u["id"] == user_id for u in listing.get_json()["data"])

    detail = client.get(f"/api/admin/users/{user_id}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.get_json()["data"]["email"] == "meera@example.com"

    blocked = client.patch(
        f"/api/admin/users/{user_id}/status", headers=admin_headers, json={"status": "blacklisted"}
    )
    assert blocked.status_code == 200
    assert client.get("/api/auth/me", headers=trekker["headers"]).status_code == 403


def test_monthly_report_reminders_schedule_and_cache(client, admin_headers):
    preview = client.get("/api/admin/reports/monthly?month=2026-11", headers=admin_headers)
    assert preview.status_code == 200
    data = preview.get_json()["data"]
    assert "<html" in data["html"].lower()
    assert data["month"] == "November 2026"

    sent = client.post("/api/admin/reports/monthly/send", headers=admin_headers, json={"month": "2026-11"})
    assert sent.status_code == 200
    assert sent.get_json()["data"]["mode"] in ("inline", "celery")

    reminders = client.post("/api/admin/jobs/reminders", headers=admin_headers)
    assert reminders.status_code == 200

    schedule = client.get("/api/admin/jobs/schedule", headers=admin_headers)
    assert schedule.status_code == 200
    assert len(schedule.get_json()["data"]["schedule"]) >= 2

    cache_info = client.get("/api/admin/cache", headers=admin_headers)
    assert cache_info.status_code == 200
    cleared = client.post("/api/admin/cache/clear", headers=admin_headers)
    assert cleared.status_code == 200

    activity = client.get("/api/admin/activity", headers=admin_headers)
    assert activity.status_code == 200
    assert isinstance(activity.get_json()["data"], list)
