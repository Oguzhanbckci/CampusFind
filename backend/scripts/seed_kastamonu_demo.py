"""Kastamonu Universitesi Kuzeykent Yerleskesi sunumluk demo verisi betigi.

Kullanim (PowerShell, backend klasorunden):
    .\.venv\Scripts\python.exe scripts\seed_kastamonu_demo.py
    .\.venv\Scripts\python.exe scripts\seed_kastamonu_demo.py --clean

Guvenlik:
- Hicbir gizli anahtar ekrana yazdirilmaz.
- Tum demo ilanlari aciklamasinda [DEMO-SEED] etiketi tasir.
- --clean komutu yalnizca [DEMO-SEED] etiketli ilanlari (ve bagli eslesme/talep/bildirimlerini) siler;
  gercek kullanici ilanlarina dokunmaz.
"""

from __future__ import annotations

import argparse
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from supabase import Client

from app.core.db import get_supabase_client, is_supabase_configured
from app.core.deps import sync_public_user
from app.routers.locations import sync_kastamonu_locations_in_db
from app.services.matching_service import run_matching_for_item

DEMO_TAG = "[DEMO-SEED]"

DEMO_USERS = [
    {
        "full_name": "Ali Yılmaz (Demo)",
        "email": "demo.ali@ogr.kastamonu.edu.tr",
        "password": "Password123",
    },
    {
        "full_name": "Zeynep Kaya (Demo)",
        "email": "demo.zeynep@kastamonu.edu.tr",
        "password": "Password123",
    },
]


def _ensure_demo_user(sb: Client, full_name: str, email: str, password: str) -> str:
    """Create or reuse a demo user and return its public.users id."""
    normalized_email = email.strip().lower()
    existing = (
        sb.table("users")
        .select("id,full_name,email,is_campus_verified")
        .eq("email", normalized_email)
        .limit(1)
        .execute()
    )
    if existing.data:
        return str(existing.data[0]["id"])

    auth_user_id: str | None = None
    try:
        created = sb.auth.admin.create_user(
            {
                "email": normalized_email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"full_name": full_name},
            }
        )
        auth_user = getattr(created, "user", None)
        if auth_user is not None and getattr(auth_user, "id", None):
            auth_user_id = str(auth_user.id)
    except Exception:
        # Kullanici Auth'ta zaten varsa tekrar public.users uzerinden dene
        recheck = (
            sb.table("users")
            .select("id")
            .eq("email", normalized_email)
            .limit(1)
            .execute()
        )
        if recheck.data:
            return str(recheck.data[0]["id"])
        raise

    if not auth_user_id:
        raise RuntimeError(f"Demo kullanicisi olusturulamadi: {normalized_email}")

    profile = sync_public_user(
        sb=sb,
        user_id=auth_user_id,
        email=normalized_email,
        full_name=full_name,
    )
    return profile.id


def _has_existing_demo_items(sb: Client) -> bool:
    res = sb.table("items").select("id,description").execute()
    return any(DEMO_TAG in str(row.get("description") or "") for row in (res.data or []))


def _insert_item_safe(sb: Client, data: dict[str, Any]) -> dict[str, Any]:
    try:
        res = sb.table("items").insert(data).execute()
    except Exception as exc:
        msg = str(exc).lower()
        if "custody_type" not in msg and "custody_note" not in msg and "pgrst204" not in msg:
            raise
        legacy = {k: v for k, v in data.items() if k not in {"custody_type", "custody_note"}}
        res = sb.table("items").insert(legacy).execute()
    return (res.data or [{}])[0]


def seed_demo_data(sb: Client) -> dict[str, Any]:
    """Seed 10 realistic Kastamonu Kuzeykent demo items, matches, notifications, and 1 resolved claim."""
    locations = sync_kastamonu_locations_in_db(sb)
    loc_id_by_code = {loc.zone_code: loc.id for loc in locations}

    if _has_existing_demo_items(sb):
        return {"skipped": True, "items_created": 0, "matches_created": 0}

    ali_id = _ensure_demo_user(sb, **DEMO_USERS[0])
    zeynep_id = _ensure_demo_user(sb, **DEMO_USERS[1])

    today = date.today()
    yesterday = today - timedelta(days=1)
    two_days_ago = today - timedelta(days=2)

    demo_specs: list[dict[str, Any]] = [
        # 1. Cift: Bilgehan Bilgili Merkez Kutuphanesi — Siyah JBL Kulaklik (canli sunum ornegi)
        {
            "user_id": ali_id,
            "type": "LOST",
            "status": "ACTIVE",
            "title": "Siyah JBL Kulaklık Kaybettim",
            "description": f"{DEMO_TAG} Sessiz çalışma salonu 2. katta unuttum. Kablosuz kulak üstü model.",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": "JBL",
            "location_id": loc_id_by_code["KUTUP"],
            "event_date": yesterday.isoformat(),
            "verification_question": None,
            "custody_type": "WITH_FINDER",
            "custody_note": None,
        },
        {
            "user_id": zeynep_id,
            "type": "FOUND",
            "status": "ACTIVE",
            "title": "Kütüphanede Siyah Kablosuz Kulaklık Buldum",
            "description": f"{DEMO_TAG} Çalışma masasında şarj kutusuz bulundu; kütüphane danışmasına teslim edildi.",
            "main_category": "elektronik",
            "sub_category": "kulaklik",
            "color": "siyah",
            "brand": None,
            "location_id": loc_id_by_code["KUTUP"],
            "event_date": today.isoformat(),
            "verification_question": "Kılıfın / sağ kulaklığın yanında ne tür bir işaret veya sticker var?",
            "custody_type": "BUILDING_DESK",
            "custody_note": "Zemin kat kütüphane danışma bankosu",
        },
        # 2. Cift: Muhendislik ve Mimarlik — Lenovo Sarj Adaptoru
        {
            "user_id": zeynep_id,
            "type": "LOST",
            "status": "ACTIVE",
            "title": "Lenovo Type-C Laptop Şarj Aleti",
            "description": f"{DEMO_TAG} Bilgisayar mühendisliği amfisinde prizde kaldı, 65W siyah adaptör.",
            "main_category": "elektronik",
            "sub_category": "laptop_sarj",
            "color": "siyah",
            "brand": "Lenovo",
            "location_id": loc_id_by_code["MUHMIM"],
            "event_date": yesterday.isoformat(),
            "verification_question": None,
            "custody_type": "WITH_FINDER",
            "custody_note": None,
        },
        {
            "user_id": ali_id,
            "type": "FOUND",
            "status": "ACTIVE",
            "title": "Mühendislik Amfide Siyah Şarj Adaptörü",
            "description": f"{DEMO_TAG} Type-C uçlu siyah bilgisayar adaptörü bulundu, ana güvenliğe bırakıldı.",
            "main_category": "elektronik",
            "sub_category": "laptop_sarj",
            "color": "siyah",
            "brand": "Lenovo",
            "location_id": loc_id_by_code["MUHMIM"],
            "event_date": today.isoformat(),
            "verification_question": "Kablo sarma bandının rengi nedir?",
            "custody_type": "CAMPUS_SECURITY",
            "custody_note": "Kuzeykent ana nizamiye güvenlik noktası",
        },
        # 3. Cift: Merkezi Yemekhane — Ogrenci Karti
        {
            "user_id": ali_id,
            "type": "LOST",
            "status": "ACTIVE",
            "title": "Kastamonu Üni Öğrenci Kartı",
            "description": f"{DEMO_TAG} Öğle yemeği sırasında yemekhane turnikesi civarında düşürdüm.",
            "main_category": "cuzdan_kart",
            "sub_category": "ogrenci_karti",
            "color": "mavi",
            "brand": None,
            "location_id": loc_id_by_code["YEMEK"],
            "event_date": today.isoformat(),
            "verification_question": None,
            "custody_type": "WITH_FINDER",
            "custody_note": None,
        },
        {
            "user_id": zeynep_id,
            "type": "FOUND",
            "status": "ACTIVE",
            "title": "Yemekhanede Mavi Kampüs Kartı Bulundu",
            "description": f"{DEMO_TAG} Mavi koruma kılıfında öğrenci kartı bulundu, bende duruyor.",
            "main_category": "cuzdan_kart",
            "sub_category": "ogrenci_karti",
            "color": "mavi",
            "brand": None,
            "location_id": loc_id_by_code["YEMEK"],
            "event_date": today.isoformat(),
            "verification_question": "Kart üzerindeki bölüm adı nedir?",
            "custody_type": "WITH_FINDER",
            "custody_note": None,
        },
        # 4. Ek aktif ilanlar (harita hotspot & kategori dagilimi icin)
        {
            "user_id": ali_id,
            "type": "LOST",
            "status": "ACTIVE",
            "title": "Lacivert Nike Sırt Çantası",
            "description": f"{DEMO_TAG} İİBF kantininde unutuldu, içinde ders notları mevcut.",
            "main_category": "canta",
            "sub_category": "sirt_cantasi",
            "color": "lacivert",
            "brand": "Nike",
            "location_id": loc_id_by_code["IIBF"],
            "event_date": yesterday.isoformat(),
            "verification_question": None,
            "custody_type": "WITH_FINDER",
            "custody_note": None,
        },
        {
            "user_id": zeynep_id,
            "type": "FOUND",
            "status": "ACTIVE",
            "title": "Spor Merkezinde Siyah Termos Bulundu",
            "description": f"{DEMO_TAG} Ay Yıldız Spor ve Yaşam Merkezi tribünde bulundu.",
            "main_category": "diger",
            "sub_category": "suluk_termos",
            "color": "siyah",
            "brand": "Stanley",
            "location_id": loc_id_by_code["SPOR"],
            "event_date": today.isoformat(),
            "verification_question": "Termosun alt kısmında çizik veya etiket var mı?",
            "custody_type": "BUILDING_DESK",
            "custody_note": "Spor salonu giriş danışması",
        },
        # 5. Cozulmus cift (teslim orani ve ortalama teslim suresi istatistigi icin)
        {
            "user_id": ali_id,
            "type": "LOST",
            "status": "RESOLVED",
            "title": "Kahverengi Deri Cüzdan",
            "description": f"{DEMO_TAG} Ring durağında kaybolmuştu, QR kod ile teslim alındı.",
            "main_category": "cuzdan_kart",
            "sub_category": "cuzdan",
            "color": "kahverengi",
            "brand": None,
            "location_id": loc_id_by_code["RING"],
            "event_date": two_days_ago.isoformat(),
            "verification_question": None,
            "custody_type": "WITH_FINDER",
            "custody_note": None,
        },
        {
            "user_id": zeynep_id,
            "type": "FOUND",
            "status": "RESOLVED",
            "title": "Ana Ring Durağında Kahverengi Cüzdan",
            "description": f"{DEMO_TAG} Sahibi doğrulama sorusunu doğru yanıtladı ve teslim edildi.",
            "main_category": "cuzdan_kart",
            "sub_category": "cuzdan",
            "color": "kahverengi",
            "brand": None,
            "location_id": loc_id_by_code["RING"],
            "event_date": two_days_ago.isoformat(),
            "verification_question": "İçindeki ulaşım kartının son 3 hanesi nedir?",
            "custody_type": "CAMPUS_SECURITY",
            "custody_note": "Ring durağı yakını güvenlik noktası",
        },
    ]

    created_ids: list[str] = []
    for spec in demo_specs:
        row = _insert_item_safe(sb, spec)
        if row.get("id"):
            created_ids.append(str(row["id"]))

    # Aktif ilanlar icin cift yonlu otomatik eslestirmeyi calistir
    total_matches = 0
    for item_id in created_ids[:8]:
        matches = run_matching_for_item(sb, item_id)
        total_matches += len(matches)

    # Cozulmus cift icin ornek eslesme + 4 saatte tamamlanmis claim kaydi ekle
    if len(created_ids) >= 10:
        resolved_lost_id, resolved_found_id = created_ids[8], created_ids[9]
        m_res = (
            sb.table("matches")
            .insert(
                {
                    "lost_item_id": resolved_lost_id,
                    "found_item_id": resolved_found_id,
                    "total_score": 0.92,
                    "confidence_ratio": 0.85,
                    "score_breakdown": {},
                    "algorithm_version": "v1_rule",
                    "status": "CONFIRMED",
                }
            )
            .execute()
        )
        if m_res.data:
            now = datetime.now(timezone.utc)
            sb.table("claims").insert(
                {
                    "match_id": str(m_res.data[0]["id"]),
                    "claimer_id": ali_id,
                    "verification_answer": "482 (Demo doğrulama)",
                    "status": "APPROVED",
                    "handover_code": "123456",
                    "created_at": (now - timedelta(hours=4)).isoformat(),
                    "resolved_at": now.isoformat(),
                }
            ).execute()
            total_matches += 1

    return {
        "skipped": False,
        "items_created": len(created_ids),
        "matches_created": total_matches,
    }


def clean_demo_data(sb: Client) -> dict[str, int]:
    """Delete only [DEMO-SEED] items and any matches/claims/notifications tied to them."""
    items_res = sb.table("items").select("id,description").execute()
    demo_item_ids = {
        str(row["id"])
        for row in (items_res.data or [])
        if DEMO_TAG in str(row.get("description") or "")
    }
    if not demo_item_ids:
        return {"items_deleted": 0, "matches_deleted": 0, "claims_deleted": 0, "notifications_deleted": 0}

    matches_res = sb.table("matches").select("id,lost_item_id,found_item_id").execute()
    demo_match_ids = {
        str(m["id"])
        for m in (matches_res.data or [])
        if str(m.get("lost_item_id")) in demo_item_ids or str(m.get("found_item_id")) in demo_item_ids
    }

    claims_deleted = 0
    notif_deleted = 0
    matches_deleted = 0

    for mid in demo_match_ids:
        c_del = sb.table("claims").delete().eq("match_id", mid).execute()
        claims_deleted += len(c_del.data or [])
        n_del = sb.table("notifications").delete().eq("match_id", mid).execute()
        notif_deleted += len(n_del.data or [])
        m_del = sb.table("matches").delete().eq("id", mid).execute()
        matches_deleted += len(m_del.data or [])

    items_deleted = 0
    for iid in demo_item_ids:
        i_del = sb.table("items").delete().eq("id", iid).execute()
        items_deleted += len(i_del.data or [])

    return {
        "items_deleted": items_deleted,
        "matches_deleted": matches_deleted,
        "claims_deleted": claims_deleted,
        "notifications_deleted": notif_deleted,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="CampusFind Kastamonu demo veri betigi")
    parser.add_argument("--clean", action="store_true", help="Yalnizca [DEMO-SEED] verilerini temizler")
    args = parser.parse_args()

    if not is_supabase_configured():
        print("[HATA] backend/.env icinde SUPABASE_URL veya SUPABASE_SERVICE_ROLE_KEY eksik.")
        return 1
    sb = get_supabase_client()
    if sb is None:
        print("[HATA] Supabase istemcisi olusturulamadi.")
        return 1

    if args.clean:
        result = clean_demo_data(sb)
        print(f"[OK] Demo veriler temizlendi: {result}")
    else:
        result = seed_demo_data(sb)
        if result["skipped"]:
            print("[BILGI] Demo veriler zaten mevcut (tekrar eklenmedi). Yenilemek icin once --clean calistirin.")
        else:
            print(f"[OK] Sunumluk demo veriler yuklendi: {result}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
