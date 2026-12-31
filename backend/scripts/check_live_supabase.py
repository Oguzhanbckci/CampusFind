"""Canli Supabase saglik ve migration kontrol betigi (A1).

Calistirma (PowerShell, backend klasorunden):
    .\.venv\Scripts\python.exe scripts\check_live_supabase.py

Guvenlik: Hicbir gizli anahtar (secret / anon key) ekrana yazdirilmaz.
"""

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.db import get_supabase_client, is_supabase_configured
from app.routers.locations import KASTAMONU_LOCATION_ORDER

REQUIRED_TABLES = [
    "users",
    "campus_locations",
    "items",
    "matches",
    "claims",
    "notifications",
    "messages",
]


def main() -> int:
    print("=== CampusFind Canli Supabase Kontrolu ===")
    if not is_supabase_configured():
        print("[HATA] backend/.env icinde SUPABASE_URL veya SUPABASE_SERVICE_ROLE_KEY eksik.")
        return 1

    sb = get_supabase_client()
    if sb is None:
        print("[HATA] Supabase istemcisi olusturulamadi.")
        return 1

    all_ok = True
    for table in REQUIRED_TABLES:
        try:
            res = sb.table(table).select("*").limit(1).execute()
            count_hint = len(res.data or [])
            print(f"[OK] Tablo erisilebilir: public.{table} (ornek satir: {count_hint})")
        except Exception as exc:
            all_ok = False
            print(f"[HATA] public.{table} okunamadi: {exc}")

    # Kastamonu 15 bina kontrolu
    try:
        loc_res = sb.table("campus_locations").select("name,latitude,longitude").execute()
        rows = loc_res.data or []
        names = {str(r.get("name")) for r in rows}
        expected = set(KASTAMONU_LOCATION_ORDER.keys())
        missing = expected - names
        kutup = next((r for r in rows if r.get("name") == "Bilgehan Bilgili Merkez Kütüphanesi"), None)
        if missing:
            all_ok = False
            print(f"[UYARI] Eksik Kastamonu bina kayitlari ({len(missing)}): {sorted(missing)[:3]}...")
        else:
            print("[OK] 15 Kastamonu Kuzeykent binasi mevcut.")
        if kutup:
            lat = float(kutup.get("latitude") or 0.0)
            lng = float(kutup.get("longitude") or 0.0)
            if abs(lat - 41.43591) <= 0.001:
                print(f"[OK] Kutuphane OSM koordinati guncel ({lat}, {lng}).")
            else:
                print(f"[UYARI] Kutuphane koordinati eski ({lat}, {lng}); 002_seed veya GET /api/v1/locations calistirin.")
    except Exception as exc:
        all_ok = False
        print(f"[HATA] campus_locations kontrol edilemedi: {exc}")

    # 003 ve 004 migration sutun kontrolleri
    for tbl, cols in [
        ("items", "custody_type,custody_note"),
        ("users", "trust_score,flag_status,claims_total,claims_rejected,claims_successful"),
        ("users", "avatar_url"),
    ]:
        try:
            sb.table(tbl).select(cols).limit(1).execute()
            print(f"[OK] 003 migration sutunlari hazir: public.{tbl} ({cols})")
        except Exception as exc:
            all_ok = False
            msg = str(exc).lower()
            if "42501" in msg or "permission denied" in msg:
                print(
                    f"[HATA] public.{tbl} yetki hatasi (42501): "
                    "Supabase SQL Editor'de database/003_rls_custody_and_trust.sql calistirin."
                )
            else:
                print(
                    f"[UYARI] public.{tbl} icinde 003 migration sutunlari eksik ({cols}). "
                    "Supabase SQL Editor'de database/003_rls_custody_and_trust.sql calistirin."
                )

    # Storage bucket kontrolu
    try:
        sb.storage.get_bucket("item-photos")
        print("[OK] Storage bucket mevcut: item-photos")
    except Exception as exc:
        all_ok = False
        print(f"[UYARI] Storage bucket kontrol edilemedi ('item-photos'): {exc}")

    print("=== Kontrol Tamamlandi ===")
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
