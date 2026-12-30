"""Faz 3 testleri: Kastamonu Uni. e-posta kurali, sahiplik talebi, sohbet, QR teslim ve hotspot."""

from fastapi.testclient import TestClient

from app.core.deps import is_campus_email, require_supabase
from app.main import app
from tests.test_faz1_api import _FakeSupabase


def _setup(monkeypatch) -> tuple[_FakeSupabase, TestClient, dict[str, str], dict[str, str]]:
    fake_sb = _FakeSupabase()
    fake_sb.tables["campus_locations"].extend(
        [
            {
                "id": 2,
                "name": "Bilgehan Bilgili Merkez Kütüphanesi",
                "zone_code": "KUTUP",
                "latitude": 41.42465,
                "longitude": 33.77045,
            },
            {
                "id": 3,
                "name": "Mühendislik ve Mimarlık Fakültesi",
                "zone_code": "MUHMIM",
                "latitude": 41.42580,
                "longitude": 33.77130,
            },
        ]
    )
    app.dependency_overrides[require_supabase] = lambda: fake_sb
    monkeypatch.setattr("app.routers.locations.get_supabase_client", lambda: fake_sb)
    client = TestClient(app)

    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Ali", "email": "ali@ogr.kastamonu.edu.tr", "password": "Password123"},
    )
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Ayşe", "email": "ayse@kastamonu.edu.tr", "password": "Password123"},
    )
    return (
        fake_sb,
        client,
        {"Authorization": "Bearer tok-ali@ogr.kastamonu.edu.tr"},
        {"Authorization": "Bearer tok-ayse@kastamonu.edu.tr"},
    )


def teardown_function() -> None:
    app.dependency_overrides.clear()


def test_kastamonu_email_rule_and_15_locations(monkeypatch) -> None:
    assert is_campus_email("ogrenci@ogr.kastamonu.edu.tr") is True
    assert is_campus_email("akademisyen@kastamonu.edu.tr") is True
    assert is_campus_email("baska@ornek.edu.tr") is False
    assert is_campus_email("test@gmail.com") is False

    fake_sb, client, _, _ = _setup(monkeypatch)
    # Eski demo lokasyon bulunsa bile sync sonrasi sadece Kastamonu binalari donmeli
    fake_sb.tables["campus_locations"].append(
        {"id": 99, "name": "Eski Demo Bina", "zone_code": "DEMO", "latitude": 41.0, "longitude": 28.0}
    )
    resp = client.get("/api/v1/locations")
    assert resp.status_code == 200
    names = [loc["name"] for loc in resp.json()]
    assert len(names) == 15
    assert "Bilgehan Bilgili Merkez Kütüphanesi" in names
    assert "Eski Demo Bina" not in names


def test_full_anti_fraud_claim_chat_and_qr_handover(monkeypatch) -> None:
    _, client, ali_headers, ayse_headers = _setup(monkeypatch)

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
            "location_id": 2,
            "event_date": "2026-12-27",
        },
    ).json()["id"]

    found_id = client.post(
        "/api/v1/items",
        headers=ayse_headers,
        json={
            "type": "FOUND",
            "title": "Kütüphanede siyah kulaklık buldum",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": "JBL",
            "location_id": 2,
            "event_date": "2026-12-28",
            "verification_question": "Kılıfın arkasında ne sticker'ı var?",
        },
    ).json()["id"]

    match_id = client.get(f"/api/v1/items/{lost_id}/matches").json()[0]["id"]

    # Dogrulama sorusuna yanit yoksa 422
    no_answer = client.post(
        "/api/v1/claims",
        headers=ali_headers,
        json={"match_id": match_id},
    )
    assert no_answer.status_code == 422

    # Ali dogru yanitla talep acar
    claim_resp = client.post(
        "/api/v1/claims",
        headers=ali_headers,
        json={"match_id": match_id, "verification_answer": "Mavi uzay gemisi sticker'ı var"},
    )
    assert claim_resp.status_code == 201
    claim_id = claim_resp.json()["id"]
    assert claim_resp.json()["status"] == "PENDING"
    assert claim_resp.json()["handover_code"] is None

    # PENDING iken mesaj atilamaz (400)
    early_msg = client.post(
        f"/api/v1/claims/{claim_id}/messages",
        headers=ali_headers,
        json={"content": "Merhaba"},
    )
    assert early_msg.status_code == 400

    # Ali (claimer) onaylayamaz (403)
    ali_approve = client.patch(
        f"/api/v1/claims/{claim_id}/review",
        headers=ali_headers,
        json={"decision": "APPROVED"},
    )
    assert ali_approve.status_code == 403

    # Ayse (finder) onaylar — ama teslim kodu Ayse'ye maskeli kalmali!
    ayse_approve = client.patch(
        f"/api/v1/claims/{claim_id}/review",
        headers=ayse_headers,
        json={"decision": "APPROVED"},
    )
    assert ayse_approve.status_code == 200
    assert ayse_approve.json()["status"] == "APPROVED"
    assert ayse_approve.json()["handover_code"] is None

    # Ali (claimer) teslim kodunu gorur!
    ali_detail = client.get(f"/api/v1/claims/{claim_id}", headers=ali_headers)
    assert ali_detail.status_code == 200
    secret_code = ali_detail.json()["handover_code"]
    assert secret_code is not None and len(secret_code) == 6

    # Onay sonrasi guvenli sohbet
    m1 = client.post(
        f"/api/v1/claims/{claim_id}/messages",
        headers=ali_headers,
        json={"content": "Kütüphane girişinde buluşalım mı?"},
    )
    assert m1.status_code == 201
    m2 = client.post(
        f"/api/v1/claims/{claim_id}/messages",
        headers=ayse_headers,
        json={"content": "Olur, 14:00'te oradayım."},
    )
    assert m2.status_code == 201
    thread = client.get(f"/api/v1/claims/{claim_id}/messages", headers=ali_headers)
    assert thread.status_code == 200
    assert len(thread.json()) == 2

    # Onaylanan eslesmedeki ilanlar Kesfet'te (ACTIVE) gorunmemeli ve Mesaj Kutusu son mesaji donmeli
    active_feed = client.get("/api/v1/items")
    assert active_feed.status_code == 200
    assert active_feed.json() == []

    inbox = client.get("/api/v1/claims", headers=ali_headers)
    assert inbox.status_code == 200
    assert inbox.json()[0]["last_message"] == "Olur, 14:00'te oradayım."
    assert inbox.json()[0]["message_count"] == 2

    # Yanlis kod -> 400
    bad_code = client.post(
        f"/api/v1/claims/{claim_id}/handover",
        headers=ayse_headers,
        json={"code": "000000" if secret_code != "000000" else "999999"},
    )
    assert bad_code.status_code == 400

    # Dogru QR formati -> RESOLVED
    ok_handover = client.post(
        f"/api/v1/claims/{claim_id}/handover",
        headers=ayse_headers,
        json={"code": f"KAMPUS-HANDOVER:{claim_id}:{secret_code}"},
    )
    assert ok_handover.status_code == 200
    assert ok_handover.json()["is_resolved"] is True

    assert client.get(f"/api/v1/items/{lost_id}").json()["status"] == "RESOLVED"
    assert client.get(f"/api/v1/items/{found_id}").json()["status"] == "RESOLVED"


def test_campus_hotspots_stats(monkeypatch) -> None:
    _, client, ali_headers, ayse_headers = _setup(monkeypatch)

    client.post(
        "/api/v1/items",
        headers=ali_headers,
        json={
            "type": "LOST",
            "title": "Termos",
            "main_category": "diger",
            "sub_category": "matara_termos",
            "location_id": 2,
            "event_date": "2026-12-28",
        },
    )
    client.post(
        "/api/v1/items",
        headers=ayse_headers,
        json={
            "type": "FOUND",
            "title": "Mühendislikte Anahtar",
            "main_category": "kisisel",
            "sub_category": "anahtar",
            "location_id": 3,
            "event_date": "2026-12-28",
        },
    )

    stats = client.get("/api/v1/stats/hotspots")
    assert stats.status_code == 200
    data = stats.json()
    assert "Kastamonu Üniversitesi" in data["campus_name"]
    assert data["total_active_lost"] == 1
    assert data["total_active_found"] == 1
    assert len(data["hotspots"]) == 15
    top_names = {data["hotspots"][0]["name"], data["hotspots"][1]["name"]}
    assert "Bilgehan Bilgili Merkez Kütüphanesi" in top_names
    assert "Mühendislik ve Mimarlık Fakültesi" in top_names
