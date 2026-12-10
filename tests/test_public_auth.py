"""Public catalogue, authentication, profile and role guards."""

def test_health_and_landing(client):
    health = client.get("/api/meta/health")
    assert health.status_code == 200
    body = health.get_json()
    assert body["success"] is True
    assert body["data"]["status"] == "healthy"
    assert "cache" in body["data"]

    landing = client.get("/api/stats/landing")
    assert landing.status_code == 200
    data = landing.get_json()["data"]
    assert {"total_treks", "total_trekkers", "completed_treks", "open_treks"} <= set(data)


def test_spa_and_unknown_api(client):
    page = client.get("/")
    assert page.status_code == 200
    assert b"<div id=\"app\"" in page.data
    assert client.get("/totally-unknown-page").status_code == 200
    missing = client.get("/api/nope")
    assert missing.status_code == 404
    assert missing.get_json()["success"] is False


def test_register_login_profile_and_password(client, trekker):
    headers = trekker["headers"]
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.get_json()["data"]["email"] == "meera@example.com"

    duplicate = client.post(
        "/api/auth/register",
        json={"name": "Copy Cat", "email": "MEERA@example.com", "password": "Summit@2026"},
    )
    assert duplicate.status_code == 422
    assert "email" in duplicate.get_json()["errors"]

    weak = client.post(
        "/api/auth/register",
        json={"name": "Weak Pass", "email": "weak@example.com", "password": "short"},
    )
    assert weak.status_code == 422

    update = client.put(
        "/api/auth/profile",
        headers=headers,
        json={"name": "Meera J", "city": "Pune", "phone": "+91 90000 12345"},
    )
    assert update.status_code == 200
    assert update.get_json()["data"]["name"] == "Meera J"

    changed = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "Summit@2026", "new_password": "NewSummit@2027"},
    )
    assert changed.status_code == 200
    assert client.post(
        "/api/auth/login", json={"email": "meera@example.com", "password": "Summit@2026"}
    ).status_code == 401
    assert client.post(
        "/api/auth/login", json={"email": "meera@example.com", "password": "NewSummit@2027"}
    ).status_code == 200


def test_login_failures_and_role_guards(client, admin_headers, trekker):
    assert client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "x"}).status_code == 401
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/admin/dashboard", headers=trekker["headers"]).status_code == 403
    assert client.get("/api/staff/dashboard", headers=trekker["headers"]).status_code == 403
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer nonsense"}).status_code == 401

    # The single administrator cannot self-register another admin.
    attempt = client.post(
        "/api/auth/register",
        json={"name": "Fake Admin", "email": "fake@example.com", "password": "Summit@2026", "role": "admin"},
    )
    assert attempt.status_code == 201
    assert attempt.get_json()["data"]["user"]["role"] == "user"


def test_notifications_listing_and_read(client, app, trekker):
    listing = client.get("/api/notifications", headers=trekker["headers"])
    assert listing.status_code == 200
    items = listing.get_json()["data"]
    assert isinstance(items, list)

    from extensions import db
    from models import Notification

    with app.app_context():
        note = Notification(
            user_id=trekker["user"]["id"],
            title="Test notification",
            body="Read me once.",
            kind="system",
        )
        db.session.add(note)
        db.session.commit()
        note_id = note.id

    one = client.patch(f"/api/notifications/{note_id}/read", headers=trekker["headers"])
    assert one.status_code == 200
    assert one.get_json()["data"]["updated"] == 1
    assert client.patch("/api/notifications/999999/read", headers=trekker["headers"]).status_code == 404

    marked = client.post("/api/notifications/read", headers=trekker["headers"], json={})
    assert marked.status_code == 200
