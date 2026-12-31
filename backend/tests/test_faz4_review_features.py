"""Faz 4 / TODO_REVIEW ozellik testleri (A2, A3, A4, A5, B1, B2, C1-C3)."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.deps import require_supabase
from app.main import app
from tests.test_faz1_api import _FakeSupabase


def teardown_function() -> None:
    app.dependency_overrides.clear()


def _setup_client() -> tuple[_FakeSupabase, TestClient]:
    fake_sb = _FakeSupabase()
    fake_sb.tables["campus_locations"].extend(
        [
            {
                "id": 2,
                "name": "Bilgehan Bilgili Merkez Kütüphanesi",
                "zone_code": "KUTUP",
                "latitude": 41.43591,
                "longitude": 33.76432,
            },
            {
                "id": 14,
                "name": "Kastamonu Teknokent",
                "zone_code": "TEKNO",
                "latitude": 41.44077,
                "longitude": 33.76022,
            },
        ]
    )
    app.dependency_overrides[require_supabase] = lambda: fake_sb
    return fake_sb, TestClient(app)


def _register(client: TestClient, name: str, email: str) -> tuple[str, dict[str, str]]:
    resp = client.post(
        "/api/v1/auth/register",
        json={"full_name": name, "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    return resp.json()["id"], {"Authorization": f"Bearer tok-{email}"}


def test_a2_locations_auto_syncs_outdated_coordinates(monkeypatch) -> None:
    fake_sb = _FakeSupabase()
    fake_sb.tables["campus_locations"].append(
        {
            "id": 2,
            "name": "Bilgehan Bilgili Merkez Kütüphanesi",
            "zone_code": "KUTUP",
            "latitude": 41.42465,  # eski yaklasik koordinat
            "longitude": 33.77045,
        }
    )
    monkeypatch.setattr("app.routers.locations.get_supabase_client", lambda: fake_sb)
    client = TestClient(app)

    resp = client.get("/api/v1/locations")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 15
    kutup = next(loc for loc in data if loc["zone_code"] == "KUTUP")
    assert abs(kutup["latitude"] - 41.43591) < 0.0001
    assert abs(kutup["longitude"] - 33.76432) < 0.0001


def test_a3_a4_b1_edit_delete_custody_and_privacy() -> None:
    _, client = _setup_client()
    _, finder_h = _register(client, "Zeynep", "zeynep@ogr.kastamonu.edu.tr")
    _, other_h = _register(client, "Mehmet", "mehmet@gmail.com")

    created = client.post(
        "/api/v1/items",
        headers=finder_h,
        json={
            "type": "FOUND",
            "title": "Siyah JBL Kulaklık Bulundu",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "location_id": 2,
            "event_date": "2026-12-28",
            "custody_type": "BUILDING_DESK",
            "custody_note": "Zemin kat danışma görevlisi Ali Bey",
        },
    )
    assert created.status_code == 201
    item = created.json()
    assert item["custody_type"] == "BUILDING_DESK"
    assert item["custody_note"] == "Zemin kat danışma görevlisi Ali Bey"
    assert "email" not in item["owner"]

    # Baska kullanici duzenleyemez veya silemez
    assert (
        client.patch(
            f"/api/v1/items/{item['id']}",
            headers=other_h,
            json={"title": "Hacked title"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/items/{item['id']}", headers=other_h).status_code == 403

    # Ilan sahibi duzenler
    patched = client.patch(
        f"/api/v1/items/{item['id']}",
        headers=finder_h,
        json={
            "title": "Siyah JBL Tune Kulaklık Bulundu",
            "custody_type": "CAMPUS_SECURITY",
            "custody_note": "Ana nizamiye güvenliği",
        },
    )
    assert patched.status_code == 200
    assert patched.json()["title"] == "Siyah JBL Tune Kulaklık Bulundu"
    assert patched.json()["custody_type"] == "CAMPUS_SECURITY"
    assert patched.json()["custody_note"] == "Ana nizamiye güvenliği"

    # Ilan sahibi siler
    deleted = client.delete(f"/api/v1/items/{item['id']}", headers=finder_h)
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert client.get(f"/api/v1/items/{item['id']}").status_code == 404


def test_b2_stats_include_resolution_rate_and_categories(monkeypatch) -> None:
    fake_sb, client = _setup_client()
    monkeypatch.setattr("app.routers.locations.get_supabase_client", lambda: fake_sb)
    _, u_h = _register(client, "Ali", "ali@ogr.kastamonu.edu.tr")

    # 2 elektronik (1 RESOLVED), 1 kisisel_esya
    r1 = client.post(
        "/api/v1/items",
        headers=u_h,
        json={
            "type": "LOST",
            "title": "Siyah JBL Kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "location_id": 2,
            "event_date": "2026-12-28",
        },
    )
    r2 = client.post(
        "/api/v1/items",
        headers=u_h,
        json={
            "type": "FOUND",
            "title": "Mavi Şemsiye",
            "main_category": "diger",
            "location_id": 14,
            "event_date": "2026-12-28",
        },
    )
    assert r1.status_code == 201 and r2.status_code == 201
    client.patch(f"/api/v1/items/{r1.json()['id']}/status", headers=u_h, json={"status": "RESOLVED"})

    now = datetime.now(timezone.utc)
    fake_sb.tables["claims"].append(
        {
            "id": "claim-stat-1",
            "match_id": "m-1",
            "claimer_id": "u-1",
            "status": "APPROVED",
            "created_at": (now - timedelta(hours=6)).isoformat(),
            "resolved_at": now.isoformat(),
        }
    )

    resp = client.get("/api/v1/stats/hotspots")
    assert resp.status_code == 200
    stats = resp.json()
    assert stats["resolution_rate_percent"] == 50.0
    assert stats["avg_resolution_hours"] is not None
    assert stats["avg_resolution_hours"] >= 5.9
    assert len(stats["top_categories"]) == 2
    assert stats["top_categories"][0]["total_count"] == 1


def test_c1_c3_anti_abuse_trust_score_flagging_rate_limit_and_recovery() -> None:
    fake_sb, client = _setup_client()
    _, finder_h = _register(client, "Bulan", "bulan@kastamonu.edu.tr")
    claimer_id, claimer_h = _register(client, "Talepci", "talepci@gmail.com")

    # 3 farkli bulundu ilani olustur (minimum 4 talep altinda isaretleme YOK)
    found_ids: list[str] = []
    for idx in range(5):
        r = client.post(
            "/api/v1/items",
            headers=finder_h,
            json={
                "type": "FOUND",
                "title": f"Bulunan Eşya #{idx + 1}",
                "main_category": "elektronik",
                "sub_category": "kulaklik",
                "color": "siyah",
                "location_id": 2,
                "event_date": "2026-12-28",
                "verification_question": "Gizli işaret nedir?",
            },
        )
        assert r.status_code == 201
        found_ids.append(r.json()["id"])

    # Ilk 3 talep reddedilse bile min 4 sarti nedeniyle NONE kalmali
    for idx in range(3):
        c_resp = client.post(
            "/api/v1/claims",
            headers=claimer_h,
            json={"found_item_id": found_ids[idx], "verification_answer": "Yanlış tahmin"},
        )
        assert c_resp.status_code == 201
        cid = c_resp.json()["id"]
        # Testin rate-limit kismini ayrica olcmek icin created_at tarihini dun yap
        row = next(r for r in fake_sb.tables["claims"] if r["id"] == cid)
        row["created_at"] = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        rev = client.patch(
            f"/api/v1/claims/{cid}/review",
            headers=finder_h,
            json={"decision": "REJECTED"},
        )
        assert rev.status_code == 200

    trust_3 = client.get("/api/v1/auth/trust", headers=claimer_h).json()
    assert trust_3["claims_total"] == 3
    assert trust_3["flag_status"] == "NONE"

    # 4. talep de reddedilince abuse_risk >= 0.80 -> RESTRICTED (limit 1/gun)
    c4_resp = client.post(
        "/api/v1/claims",
        headers=claimer_h,
        json={"found_item_id": found_ids[3], "verification_answer": "Yine yanlış"},
    )
    assert c4_resp.status_code == 201
    c4_id = c4_resp.json()["id"]
    rev4 = client.patch(
        f"/api/v1/claims/{c4_id}/review",
        headers=finder_h,
        json={"decision": "REJECTED"},
    )
    assert rev4.status_code == 200

    trust_4 = client.get("/api/v1/auth/trust", headers=claimer_h).json()
    assert trust_4["claims_total"] == 4
    assert trust_4["flag_status"] in {"WATCH", "RESTRICTED"}
    assert trust_4["trust_score"] < 40
    assert rev4.json()["claimer"]["trust_warning"] is not None
    assert "email" not in rev4.json()["claimer"]

    # RESTRICTED ise bugun 1 talep zaten acildigi icin 5. talep 429 donmeli
    if trust_4["flag_status"] == "RESTRICTED":
        blocked = client.post(
            "/api/v1/claims",
            headers=claimer_h,
            json={"found_item_id": found_ids[4], "verification_answer": "Deneme"},
        )
        assert blocked.status_code == 429

    # Basarili teslim skoru toparlamali (yeni bir gunde onay + teslim)
    for r in fake_sb.tables["claims"]:
        if r["claimer_id"] == claimer_id:
            r["created_at"] = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()

    c5_resp = client.post(
        "/api/v1/claims",
        headers=claimer_h,
        json={"found_item_id": found_ids[4], "verification_answer": "Doğru sticker"},
    )
    assert c5_resp.status_code == 201
    c5_id = c5_resp.json()["id"]
    client.patch(f"/api/v1/claims/{c5_id}/review", headers=finder_h, json={"decision": "APPROVED"})
    claimer_detail = client.get(f"/api/v1/claims/{c5_id}", headers=claimer_h).json()
    code = claimer_detail["handover_code"]
    handover = client.post(
        f"/api/v1/claims/{c5_id}/handover",
        headers=finder_h,
        json={"code": code},
    )
    assert handover.status_code == 200
    trust_after = client.get("/api/v1/auth/trust", headers=claimer_h).json()
    assert trust_after["claims_successful"] == 1
    assert trust_after["trust_score"] > trust_4["trust_score"]


def test_a5_v2_hybrid_match_endpoint_with_embeddings() -> None:
    _, client = _setup_client()
    payload = {
        "lost_item": {
            "type": "LOST",
            "title": "Siyah kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "event_date": "2026-12-28",
        },
        "found_item": {
            "type": "FOUND",
            "title": "Kütüphanede kablosuz kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "event_date": "2026-12-28",
        },
        "lost_image_embedding": [0.8, 0.6, 0.0, 0.0],
        "found_image_embedding": [0.78, 0.62, 0.0, 0.0],
    }
    resp = client.post("/api/v2/match/hybrid", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["algorithm_version"] == "v2_hybrid_clip"
    assert "photo" in data["breakdown"]
    assert data["percentage"] >= 85


def test_live_v2_auto_upgrade_when_image_embedding_present() -> None:
    from app.services.matching_service import run_matching_for_item

    fake_sb, client = _setup_client()
    _, u1_h = _register(client, "Ali", "ali@ogr.kastamonu.edu.tr")
    _, u2_h = _register(client, "Zeynep", "zeynep@kastamonu.edu.tr")

    lost = client.post(
        "/api/v1/items",
        headers=u1_h,
        json={
            "type": "LOST",
            "title": "Siyah JBL Kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "location_id": 2,
            "event_date": "2026-12-28",
        },
    ).json()
    found = client.post(
        "/api/v1/items",
        headers=u2_h,
        json={
            "type": "FOUND",
            "title": "Kütüphanede Siyah Kulaklık",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "location_id": 2,
            "event_date": "2026-12-28",
        },
    ).json()

    # Birinde liste, digerinde pgvector string formatinda embedding ata
    for row in fake_sb.tables["items"]:
        if row["id"] == lost["id"]:
            row["image_embedding"] = [0.8, 0.6, 0.0, 0.0]
        elif row["id"] == found["id"]:
            row["image_embedding"] = "[0.78, 0.62, 0.0, 0.0]"

    saved = run_matching_for_item(fake_sb, lost["id"])
    assert len(saved) == 1
    assert saved[0]["algorithm_version"] == "v2_hybrid_clip"
    assert "photo" in saved[0]["score_breakdown"]


def test_demo_seed_and_clean_script() -> None:
    from scripts.seed_kastamonu_demo import clean_demo_data, seed_demo_data

    fake_sb, client = _setup_client()
    _, real_h = _register(client, "Gerçek Kullanıcı", "gercek@ogr.kastamonu.edu.tr")
    real_item = client.post(
        "/api/v1/items",
        headers=real_h,
        json={
            "type": "LOST",
            "title": "Gerçek Kayıp İlanı",
            "description": "Bu ilan --clean ile silinmemelidir.",
            "main_category": "diger",
            "location_id": 2,
            "event_date": "2026-12-28",
        },
    ).json()

    seeded = seed_demo_data(fake_sb)
    assert seeded["skipped"] is False
    assert seeded["items_created"] == 10
    assert seeded["matches_created"] >= 3

    # Tekrar cagrildiginda kopya eklememeli (idempotent)
    seeded_again = seed_demo_data(fake_sb)
    assert seeded_again["skipped"] is True

    # Temizleme yalnizca [DEMO-SEED] kayitlarini silmeli
    cleaned = clean_demo_data(fake_sb)
    assert cleaned["items_deleted"] == 10
    remaining_ids = [r["id"] for r in fake_sb.tables["items"]]
    assert real_item["id"] in remaining_ids


def test_review2_otp_cancel_bruteforce_and_message_notif() -> None:
    _, client = _setup_client()
    _, std_h = _register(client, "Standart Ogrenci", "std@gmail.com")
    _, finder_h = _register(client, "Bulan Ogrenci", "bulan2@kastamonu.edu.tr")

    # 1. Kurumsal olmayan adrese OTP istenemez (400)
    bad_otp = client.post("/api/v1/auth/request-campus-otp", headers=std_h, json={"email": "std@gmail.com"})
    assert bad_otp.status_code == 400

    # Gecerli @ogr.kastamonu.edu.tr ile 6 haneli OTP iste ve dogrula -> rozet True olmali
    ok_otp = client.post(
        "/api/v1/auth/request-campus-otp",
        headers=std_h,
        json={"email": "oguzhan@ogr.kastamonu.edu.tr"},
    )
    assert ok_otp.status_code == 200
    demo_code = ok_otp.json()["demo_otp_code"]
    assert demo_code and len(demo_code) == 6

    verified = client.post(
        "/api/v1/auth/verify-campus-otp",
        headers=std_h,
        json={"code": demo_code},
    )
    assert verified.status_code == 200
    assert verified.json()["is_campus_verified"] is True

    # 2. Eslesme + dogrudan talep (yardimci "Sahiplik Talebi: ..." kaydi mine listesinde gizlenmeli)
    found_item = client.post(
        "/api/v1/items",
        headers=finder_h,
        json={
            "type": "FOUND",
            "title": "Kütüphanede Mavi Casio Saat",
            "main_category": "kisisel",
            "sub_category": "saat",
            "color": "mavi",
            "brand": "Casio",
            "location_id": 2,
            "event_date": "2026-12-30",
        },
    ).json()

    claim = client.post(
        "/api/v1/claims",
        headers=std_h,
        json={"found_item_id": found_item["id"]},
    ).json()
    cid = claim["id"]

    mine_items = client.get("/api/v1/items?mine=true&status=ALL", headers=std_h).json()
    assert all(not r["title"].startswith("Sahiplik Talebi: ") for r in mine_items)

    # Onayla -> ilan Kesfet'ten kalkar
    client.patch(f"/api/v1/claims/{cid}/review", headers=finder_h, json={"decision": "APPROVED"})
    assert client.get("/api/v1/items").json() == []

    # 3. Sohbet mesaji karsi tarafa "Yeni Mesaj" bildirimi uretmeli
    msg_resp = client.post(
        f"/api/v1/claims/{cid}/messages",
        headers=std_h,
        json={"content": "Merhaba, saat 15:00 uygun mu?"},
    )
    assert msg_resp.status_code == 201
    finder_notifs = client.get("/api/v1/notifications", headers=finder_h).json()
    assert any("Yeni Mesaj:" in n["title"] for n in finder_notifs)

    # 4. 5 yanlis teslim kodu denemesinde brute-force kilidi (429) devreye girmeli
    for attempt in range(5):
        wrong = client.post(
            f"/api/v1/claims/{cid}/handover",
            headers=finder_h,
            json={"code": "000000"},
        )
        if attempt < 4:
            assert wrong.status_code == 400
        else:
            assert wrong.status_code == 429

    # 5. Talebi iptal et -> ilan tekrar ACTIVE olup Kesfet akisina donmeli!
    cancelled = client.post(f"/api/v1/claims/{cid}/cancel", headers=std_h)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "REJECTED"
    active_after_cancel = client.get("/api/v1/items").json()
    assert any(i["id"] == found_item["id"] and i["status"] == "ACTIVE" for i in active_after_cancel)


def test_review2_pagination_expiry_reports_and_account_delete() -> None:
    from app.services.matching_service import archive_expired_active_items

    fake_sb, client = _setup_client()
    user_id, user_h = _register(client, "Ahmet Ogrenci", "ahmet@ogr.kastamonu.edu.tr")
    _, mod_h = _register(client, "Kampus Guvenlik", "guvenlik@kastamonu.edu.tr")

    created_ids: list[str] = []
    for idx in range(5):
        resp = client.post(
            "/api/v1/items",
            headers=user_h,
            json={
                "type": "LOST",
                "title": f"Sayfalama Test Ilani {idx + 1}",
                "main_category": "diger",
                "sub_category": "diger",
                "location_id": 2,
                "event_date": "2026-12-30",
            },
        )
        assert resp.status_code == 201
        created_ids.append(resp.json()["id"])

    # 1. Sayfalama (limit=2, offset=2)
    page1 = client.get("/api/v1/items?limit=2&offset=0").json()
    page2 = client.get("/api/v1/items?limit=2&offset=2").json()
    assert len(page1) == 2
    assert len(page2) == 2
    assert {r["id"] for r in page1}.isdisjoint({r["id"] for r in page2})

    # 2. 30 gunluk otomatik arsivleme + bildirim
    old_item_id = created_ids[0]
    old_row = next(r for r in fake_sb.tables["items"] if r["id"] == old_item_id)
    old_row["created_at"] = (datetime.now(timezone.utc) - timedelta(days=35)).isoformat()
    archived_count = archive_expired_active_items(fake_sb, max_age_days=30, force=True)
    assert archived_count == 1
    assert client.get(f"/api/v1/items/{old_item_id}").json()["status"] == "RESOLVED"
    notifs = client.get("/api/v1/notifications", headers=user_h).json()
    assert any("İlan Süresi Doldu" in n["title"] for n in notifs)

    # 3. Sikayet ve moderasyon (REMOVE_ITEM)
    target_item_id = created_ids[1]
    report_resp = client.post(
        "/api/v1/reports",
        headers=user_h,
        json={
            "target_type": "ITEM",
            "target_id": target_item_id,
            "reason": "SPAM_FAKE",
            "details": "Test spam ilani",
        },
    )
    assert report_resp.status_code == 201
    report_id = report_resp.json()["id"]

    listed_reports = client.get("/api/v1/reports", headers=mod_h)
    assert listed_reports.status_code == 200
    assert any(r["id"] == report_id for r in listed_reports.json())

    mod_resp = client.patch(
        f"/api/v1/reports/{report_id}/moderate",
        headers=mod_h,
        json={"action": "REMOVE_ITEM"},
    )
    assert mod_resp.status_code == 200
    assert mod_resp.json()["status"] == "RESOLVED"
    assert client.get(f"/api/v1/items/{target_item_id}").json()["status"] == "RESOLVED"

    # 4. KVKK Hesap Silme (DELETE /api/v1/auth/account)
    del_resp = client.delete("/api/v1/auth/account", headers=user_h)
    assert del_resp.status_code == 200
    assert del_resp.json() == {"deleted": True, "user_id": user_id}
    assert all(r["user_id"] != user_id for r in fake_sb.tables["items"])
    assert client.get("/api/v1/auth/me", headers=user_h).status_code == 401
