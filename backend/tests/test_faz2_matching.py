"""Faz 2 testleri: cift yonlu otomatik eslestirme ve akilli bildirim API'leri."""

from fastapi.testclient import TestClient

from app.core.deps import require_supabase
from app.main import app
from tests.test_faz1_api import _FakeSupabase


def _setup() -> tuple[_FakeSupabase, TestClient, dict[str, str], dict[str, str]]:
    fake_sb = _FakeSupabase()
    fake_sb.tables["campus_locations"].append(
        {
            "id": 1,
            "name": "Merkez Kütüphane",
            "zone_code": "KUTUP",
            "latitude": 41.0082,
            "longitude": 28.9784,
        }
    )
    app.dependency_overrides[require_supabase] = lambda: fake_sb
    client = TestClient(app)

    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Ali", "email": "ali@ogr.ornek.edu.tr", "password": "Password123"},
    )
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Ayşe", "email": "ayse@ogr.ornek.edu.tr", "password": "Password123"},
    )
    return (
        fake_sb,
        client,
        {"Authorization": "Bearer tok-ali@ogr.ornek.edu.tr"},
        {"Authorization": "Bearer tok-ayse@ogr.ornek.edu.tr"},
    )


def teardown_function() -> None:
    app.dependency_overrides.clear()


def test_lost_then_found_auto_matches_and_notifies_both_users() -> None:
    fake_sb, client, ali_headers, ayse_headers = _setup()

    lost_resp = client.post(
        "/api/v1/items",
        headers=ali_headers,
        json={
            "type": "LOST",
            "title": "Siyah JBL kulaklık kaybettim",
            "description": "Kablosuz bluetooth kulak üstü kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": "JBL",
            "location_id": 1,
            "event_date": "2026-12-27",
        },
    )
    assert lost_resp.status_code == 201
    lost_id = lost_resp.json()["id"]

    found_resp = client.post(
        "/api/v1/items",
        headers=ayse_headers,
        json={
            "type": "FOUND",
            "title": "Kütüphanede siyah kablosuz kulaklık buldum",
            "description": "Sessiz çalışma salonunda bulundu",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": None,
            "location_id": 1,
            "event_date": "2026-12-28",
        },
    )
    assert found_resp.status_code == 201
    found_id = found_resp.json()["id"]

    assert len(fake_sb.tables["matches"]) == 1

    lost_matches = client.get(f"/api/v1/items/{lost_id}/matches")
    assert lost_matches.status_code == 200
    assert len(lost_matches.json()) == 1
    m = lost_matches.json()[0]
    assert m["decision"] == "NOTIFY"
    assert m["percentage"] >= 75
    assert m["counterpart_item"]["id"] == found_id
    assert "category" in m["score_breakdown"]

    found_matches = client.get(f"/api/v1/items/{found_id}/matches")
    assert found_matches.status_code == 200
    assert found_matches.json()[0]["counterpart_item"]["id"] == lost_id

    ali_notifs = client.get("/api/v1/notifications", headers=ali_headers)
    ayse_notifs = client.get("/api/v1/notifications", headers=ayse_headers)
    assert ali_notifs.status_code == 200
    assert ayse_notifs.status_code == 200
    assert len(ali_notifs.json()) == 1
    assert len(ayse_notifs.json()) == 1
    assert ali_notifs.json()[0]["target_item_id"] == lost_id
    assert ali_notifs.json()[0]["counterpart_item_id"] == found_id
    assert ayse_notifs.json()[0]["target_item_id"] == found_id
    assert ayse_notifs.json()[0]["percentage"] == m["percentage"]


def test_found_then_lost_reverse_direction() -> None:
    _, client, ali_headers, ayse_headers = _setup()

    found_resp = client.post(
        "/api/v1/items",
        headers=ayse_headers,
        json={
            "type": "FOUND",
            "title": "Siyah kablosuz JBL kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": "JBL",
            "location_id": 1,
            "event_date": "2026-12-28",
        },
    )
    assert found_resp.status_code == 201
    found_id = found_resp.json()["id"]

    lost_resp = client.post(
        "/api/v1/items",
        headers=ali_headers,
        json={
            "type": "LOST",
            "title": "Siyah JBL kulaklık kaybettim",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": "JBL",
            "location_id": 1,
            "event_date": "2026-12-27",
        },
    )
    assert lost_resp.status_code == 201

    found_matches = client.get(f"/api/v1/items/{found_id}/matches")
    assert found_matches.status_code == 200
    assert len(found_matches.json()) == 1
    assert found_matches.json()[0]["decision"] == "NOTIFY"


def test_category_gate_and_solo_user_single_notification() -> None:
    fake_sb, client, ali_headers, _ = _setup()

    # Farkli kategori -> eslesme olmamali
    client.post(
        "/api/v1/items",
        headers=ali_headers,
        json={
            "type": "LOST",
            "title": "Siyah deri cüzdan",
            "main_category": "kisisel",
            "sub_category": "cuzdan",
            "color": "siyah",
            "location_id": 1,
            "event_date": "2026-12-27",
        },
    )
    client.post(
        "/api/v1/items",
        headers=ali_headers,
        json={
            "type": "FOUND",
            "title": "Siyah kulaklık bulundu",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "location_id": 1,
            "event_date": "2026-12-27",
        },
    )
    assert len(fake_sb.tables["matches"]) == 0
    assert len(fake_sb.tables["notifications"]) == 0

    # Ayni kullanici kendi hesabinda LOST + FOUND acarsa tek bildirim dusmeli
    client.post(
        "/api/v1/items",
        headers=ali_headers,
        json={
            "type": "LOST",
            "title": "Siyah kulaklık kaybettim",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "location_id": 1,
            "event_date": "2026-12-27",
        },
    )
    assert len(fake_sb.tables["matches"]) == 1
    assert len(fake_sb.tables["notifications"]) == 1


def test_rematch_idempotent_and_notification_read_flow() -> None:
    fake_sb, client, ali_headers, ayse_headers = _setup()

    lost_id = client.post(
        "/api/v1/items",
        headers=ali_headers,
        json={
            "type": "LOST",
            "title": "Siyah JBL kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": "JBL",
            "location_id": 1,
            "event_date": "2026-12-27",
        },
    ).json()["id"]
    client.post(
        "/api/v1/items",
        headers=ayse_headers,
        json={
            "type": "FOUND",
            "title": "Siyah JBL kulaklık buldum",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": "JBL",
            "location_id": 1,
            "event_date": "2026-12-28",
        },
    )

    assert len(fake_sb.tables["matches"]) == 1
    assert len(fake_sb.tables["notifications"]) == 2

    # Rematch kopya kayit uretmemeli
    rematch_resp = client.post(f"/api/v1/items/{lost_id}/rematch", headers=ali_headers)
    assert rematch_resp.status_code == 200
    assert len(rematch_resp.json()) == 1
    assert len(fake_sb.tables["matches"]) == 1
    assert len(fake_sb.tables["notifications"]) == 2

    # Unread count
    count_resp = client.get("/api/v1/notifications/unread-count", headers=ali_headers)
    assert count_resp.status_code == 200
    assert count_resp.json()["unread_count"] == 1

    ali_notif_id = client.get("/api/v1/notifications", headers=ali_headers).json()[0]["id"]

    # Baskasinin bildirimini okuma -> 403
    forbidden = client.patch(f"/api/v1/notifications/{ali_notif_id}/read", headers=ayse_headers)
    assert forbidden.status_code == 403

    # Kendi bildirimini okuma -> 200
    read_resp = client.patch(f"/api/v1/notifications/{ali_notif_id}/read", headers=ali_headers)
    assert read_resp.status_code == 200
    assert read_resp.json()["is_read"] is True
    assert client.get("/api/v1/notifications/unread-count", headers=ali_headers).json()["unread_count"] == 0

    # read-all
    read_all = client.post("/api/v1/notifications/read-all", headers=ayse_headers)
    assert read_all.status_code == 200
    assert read_all.json()["unread_count"] == 0
    assert client.get("/api/v1/notifications/unread-count", headers=ayse_headers).json()["unread_count"] == 0
