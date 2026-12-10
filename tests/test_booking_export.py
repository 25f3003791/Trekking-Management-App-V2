"""Booking rules, cancellation, staff roster actions and CSV export jobs."""

from datetime import date, timedelta

from tests.conftest import login, make_trek


def test_booking_creation_cancel_and_seats(client, app, trekker):
    headers = trekker["headers"]
    trek_id = make_trek(app, total_slots=5, available_slots=5)

    created = client.post("/api/bookings", headers=headers, json={"trek_id": trek_id, "seats": 2})
    assert created.status_code == 201, created.get_json()
    booking = created.get_json()["data"]
    assert booking["status"] == "booked"
    assert booking["seats"] == 2
    assert booking["reference"].startswith("TRB-")

    duplicate = client.post("/api/bookings", headers=headers, json={"trek_id": trek_id, "seats": 1})
    assert duplicate.status_code == 409

    too_many = client.post("/api/bookings", headers=headers, json={"trek_id": trek_id, "seats": 5})
    assert too_many.status_code == 422

    detail = client.get(f"/api/bookings/{booking['id']}", headers=headers)
    assert detail.status_code == 200
    assert detail.get_json()["data"]["reference"] == booking["reference"]

    listing = client.get("/api/bookings", headers=headers)
    assert listing.status_code == 200
    assert listing.get_json()["meta"]["total"] == 1

    dashboard = client.get("/api/dashboard/user", headers=headers)
    assert dashboard.status_code == 200

    cancelled = client.patch(f"/api/bookings/{booking['id']}/cancel", headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.get_json()["data"]["status"] == "cancelled"

    # Seats are returned to inventory.
    public = client.get(f"/api/treks/{trek_id}")
    assert public.get_json()["data"]["available_slots"] == 5

    # The partial unique index only blocks *active* duplicates, so a new
    # booking is allowed after the previous one was cancelled.
    rebooked = client.post("/api/bookings", headers=headers, json={"trek_id": trek_id, "seats": 1})
    assert rebooked.status_code == 201


def test_booking_rejects_closed_full_and_past(client, app, trekker):
    headers = trekker["headers"]
    closed = make_trek(app, status="closed")
    full = make_trek(app, total_slots=1, available_slots=0)
    past = make_trek(app, start_date=date.today() - timedelta(days=3), end_date=date.today() - timedelta(days=1))

    assert client.post("/api/bookings", headers=headers, json={"trek_id": closed}).status_code == 409
    assert client.post("/api/bookings", headers=headers, json={"trek_id": full}).status_code == 409
    assert client.post("/api/bookings", headers=headers, json={"trek_id": past}).status_code == 409
    assert client.post("/api/bookings", headers=headers, json={"trek_id": 99999}).status_code == 404


def test_booking_requires_trekker_role(client, app, staff):
    trek_id = make_trek(app)
    response = client.post("/api/bookings", headers=staff["headers"], json={"trek_id": trek_id})
    assert response.status_code == 403


def test_staff_roster_actions(client, app, trekker, staff):
    trek_id = make_trek(app, assigned_staff_id=staff["user"]["id"], total_slots=6, available_slots=6)
    booking = client.post("/api/bookings", headers=trekker["headers"], json={"trek_id": trek_id, "seats": 2})
    assert booking.status_code == 201
    booking_id = booking.get_json()["data"]["id"]

    dashboard = client.get("/api/staff/dashboard", headers=staff["headers"])
    assert dashboard.status_code == 200

    roster = client.get(f"/api/staff/treks/{trek_id}/participants", headers=staff["headers"])
    assert roster.status_code == 200
    assert len(roster.get_json()["data"]["participants"]) == 1

    updated = client.patch(
        f"/api/staff/treks/{trek_id}",
        headers=staff["headers"],
        json={"meeting_point": "Base camp gate", "total_slots": 8},
    )
    assert updated.status_code == 200
    assert updated.get_json()["data"]["meeting_point"] == "Base camp gate"

    started = client.post(f"/api/staff/treks/{trek_id}/start", headers=staff["headers"])
    assert started.status_code == 200
    completed = client.post(f"/api/staff/treks/{trek_id}/complete", headers=staff["headers"])
    assert completed.status_code == 200

    booking_after = client.get(f"/api/bookings/{booking_id}", headers=trekker["headers"])
    assert booking_after.get_json()["data"]["status"] == "completed"

    # A completed booking must never be cancelled by an admin (that would
    # incorrectly release a seat after the trek has run).
    admin = login(client, "admin@trailblaze.in", "Admin@12345")
    blocked = client.patch(
        f"/api/admin/bookings/{booking_id}", headers=admin, json={"status": "cancelled"}
    )
    assert blocked.status_code == 409

    # Another staff member cannot manage this trek.
    client.post(
        "/api/admin/staff",
        headers=admin,
        json={"name": "Other Leader", "email": "other@trailblaze.in", "password": "Leader@2026"},
    )
    other = login(client, "other@trailblaze.in", "Leader@2026")
    assert client.get(f"/api/staff/treks/{trek_id}", headers=other).status_code == 403


def test_staff_cannot_start_unopened_trek(client, app, staff):
    admin = login(client, "admin@trailblaze.in", "Admin@12345")
    trek_id = make_trek(app, assigned_staff_id=staff["user"]["id"], status="pending")

    assert client.post(f"/api/staff/treks/{trek_id}/start", headers=staff["headers"]).status_code == 409
    client.patch(f"/api/admin/treks/{trek_id}/status", headers=admin, json={"status": "approved"})
    assert client.post(f"/api/staff/treks/{trek_id}/start", headers=staff["headers"]).status_code == 409
    client.patch(f"/api/admin/treks/{trek_id}/status", headers=admin, json={"status": "open"})
    assert client.post(f"/api/staff/treks/{trek_id}/start", headers=staff["headers"]).status_code == 200
    assert client.post(f"/api/staff/treks/{trek_id}/complete", headers=staff["headers"]).status_code == 200


def test_export_job_lifecycle_and_access_control(client, app, trekker):
    headers = trekker["headers"]
    trek_id = make_trek(app)
    assert client.post("/api/bookings", headers=headers, json={"trek_id": trek_id}).status_code == 201

    requested = client.post("/api/exports/bookings", headers=headers)
    assert requested.status_code == 200
    job = requested.get_json()["data"]
    assert job["status"] in ("completed", "queued", "running")
    token = job["token"]

    status = client.get(f"/api/exports/jobs/{token}", headers=headers)
    assert status.status_code == 200
    status_data = status.get_json()["data"]
    if status_data["status"] == "completed":
        download = client.get(f"/api/exports/jobs/{token}/download", headers=headers)
        assert download.status_code == 200
        assert download.headers["Content-Type"].startswith("text/csv")
        assert b"TRB-" in download.data
        assert b"Trek" in download.data

    mine = client.get("/api/exports/mine", headers=headers)
    assert mine.status_code == 200
    assert len(mine.get_json()["data"]) >= 1

    # A different user cannot download the job.
    client.post(
        "/api/auth/register",
        json={"name": "Snoop", "email": "snoop@example.com", "password": "Summit@2026"},
    )
    other = login(client, "snoop@example.com", "Summit@2026")
    assert client.get(f"/api/exports/jobs/{token}/download", headers=other).status_code == 403
