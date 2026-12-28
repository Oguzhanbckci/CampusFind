"""Kastamonu Universitesi Kuzeykent Yerleskesi bina / lokasyon uc noktalari."""

from fastapi import APIRouter, Depends
from supabase import Client

from app.core.db import get_supabase_client
from app.core.deps import require_supabase
from app.schemas import CampusLocationOut

router = APIRouter(prefix="/api/v1/locations", tags=["Kampüs Binaları"])

# database/002_seed_kastamonu_campus.sql ile birebir senkron 15 Kuzeykent binasi
KASTAMONU_CAMPUS_LOCATIONS: list[dict] = [
    {"id": 1, "name": "Rektörlük ve Öğrenci İşleri", "zone_code": "REKTOR", "latitude": 41.42370, "longitude": 33.77090},
    {"id": 2, "name": "Bilgehan Bilgili Merkez Kütüphanesi", "zone_code": "KUTUP", "latitude": 41.42465, "longitude": 33.77045},
    {"id": 3, "name": "Mühendislik ve Mimarlık Fakültesi", "zone_code": "MUHMIM", "latitude": 41.42580, "longitude": 33.77130},
    {"id": 4, "name": "Fen Fakültesi", "zone_code": "FEN", "latitude": 41.42530, "longitude": 33.76960},
    {"id": 5, "name": "Eğitim Fakültesi", "zone_code": "EGITIM", "latitude": 41.42285, "longitude": 33.77160},
    {"id": 6, "name": "İktisadi ve İdari Bilimler Fakültesi (İİBF)", "zone_code": "IIBF", "latitude": 41.42415, "longitude": 33.77210},
    {"id": 7, "name": "Orman Fakültesi", "zone_code": "ORMAN", "latitude": 41.42640, "longitude": 33.76990},
    {"id": 8, "name": "Sağlık Bilimleri Fakültesi", "zone_code": "SAGLIK", "latitude": 41.42220, "longitude": 33.76980},
    {"id": 9, "name": "İlahiyat Fakültesi", "zone_code": "ILAHIYAT", "latitude": 41.42335, "longitude": 33.76890},
    {"id": 10, "name": "Turizm Fakültesi", "zone_code": "TURIZM", "latitude": 41.42175, "longitude": 33.77110},
    {"id": 11, "name": "Merkezi Yemekhane ve Sosyal Tesisler", "zone_code": "YEMEK", "latitude": 41.42485, "longitude": 33.77145},
    {"id": 12, "name": "Ay Yıldız Spor ve Yaşam Merkezi", "zone_code": "SPOR", "latitude": 41.42720, "longitude": 33.77240},
    {"id": 13, "name": "Kastamonu Meslek Yüksekokulu (MYO)", "zone_code": "MYO", "latitude": 41.42090, "longitude": 33.77030},
    {"id": 14, "name": "Kastamonu Teknokent", "zone_code": "TEKNO", "latitude": 41.42685, "longitude": 33.77080},
    {"id": 15, "name": "Kuzeykent Kampüs Ana Ring Durağı", "zone_code": "RING", "latitude": 41.42395, "longitude": 33.77010},
]

KASTAMONU_LOCATION_ORDER: dict[str, int] = {
    loc["name"]: idx for idx, loc in enumerate(KASTAMONU_CAMPUS_LOCATIONS)
}
KEY_MARKER_NAME = "Bilgehan Bilgili Merkez Kütüphanesi"


def sync_kastamonu_locations_in_db(sb: Client) -> list[CampusLocationOut]:
    """Upsert all 15 Kastamonu University Kuzeykent buildings and return them ordered."""
    seed_rows = [
        {
            "name": loc["name"],
            "zone_code": loc["zone_code"],
            "latitude": loc["latitude"],
            "longitude": loc["longitude"],
        }
        for loc in KASTAMONU_CAMPUS_LOCATIONS
    ]
    sb.table("campus_locations").upsert(seed_rows, on_conflict="name").execute()

    refreshed = (
        sb.table("campus_locations")
        .select("id,name,zone_code,latitude,longitude")
        .order("id")
        .execute()
    )
    filtered = [
        row
        for row in (refreshed.data or [])
        if row.get("name") in KASTAMONU_LOCATION_ORDER
    ]
    filtered.sort(key=lambda r: KASTAMONU_LOCATION_ORDER.get(str(r.get("name")), 999))
    return [CampusLocationOut.model_validate(row) for row in filtered]


@router.get("", response_model=list[CampusLocationOut])
def list_campus_locations() -> list[CampusLocationOut]:
    sb = get_supabase_client()
    if sb is None:
        return [CampusLocationOut.model_validate(loc) for loc in KASTAMONU_CAMPUS_LOCATIONS]

    result = (
        sb.table("campus_locations")
        .select("id,name,zone_code,latitude,longitude")
        .order("id")
        .execute()
    )
    rows = result.data or []
    present_names = {str(row.get("name")) for row in rows}
    if KEY_MARKER_NAME not in present_names or not set(KASTAMONU_LOCATION_ORDER).issubset(present_names):
        return sync_kastamonu_locations_in_db(sb)

    # Eski demo lokasyonlari FK bozmadan yalnizca listeden gizle
    filtered = [row for row in rows if row.get("name") in KASTAMONU_LOCATION_ORDER]
    filtered.sort(key=lambda r: KASTAMONU_LOCATION_ORDER.get(str(r.get("name")), 999))
    return [CampusLocationOut.model_validate(row) for row in filtered]


@router.post("/sync-kastamonu", response_model=list[CampusLocationOut])
def sync_kastamonu_locations(
    sb: Client = Depends(require_supabase),
) -> list[CampusLocationOut]:
    return sync_kastamonu_locations_in_db(sb)
