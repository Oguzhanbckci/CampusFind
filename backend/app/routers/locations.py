"""Kastamonu Universitesi Kuzeykent Yerleskesi bina / lokasyon uc noktalari."""

from fastapi import APIRouter, Depends
from supabase import Client

from app.core.db import get_supabase_client
from app.core.deps import require_supabase
from app.schemas import CampusLocationOut

router = APIRouter(prefix="/api/v1/locations", tags=["Kampüs Binaları"])

# database/002_seed_kastamonu_campus.sql ile birebir senkron 15 Kuzeykent binasi
KASTAMONU_CAMPUS_LOCATIONS: list[dict] = [
    {"id": 1, "name": "Rektörlük ve Öğrenci İşleri", "zone_code": "REKTOR", "latitude": 41.43420, "longitude": 33.76524},
    {"id": 2, "name": "Bilgehan Bilgili Merkez Kütüphanesi", "zone_code": "KUTUP", "latitude": 41.43591, "longitude": 33.76432},
    {"id": 3, "name": "Mühendislik ve Mimarlık Fakültesi", "zone_code": "MUHMIM", "latitude": 41.43835, "longitude": 33.76360},
    {"id": 4, "name": "Fen Fakültesi", "zone_code": "FEN", "latitude": 41.43685, "longitude": 33.76395},
    {"id": 5, "name": "Eğitim Fakültesi", "zone_code": "EGITIM", "latitude": 41.42457, "longitude": 33.77141},
    {"id": 6, "name": "İktisadi ve İdari Bilimler Fakültesi (İİBF)", "zone_code": "IIBF", "latitude": 41.43499, "longitude": 33.76695},
    {"id": 7, "name": "Orman Fakültesi", "zone_code": "ORMAN", "latitude": 41.43719, "longitude": 33.76657},
    {"id": 8, "name": "Sağlık Bilimleri Fakültesi", "zone_code": "SAGLIK", "latitude": 41.43298, "longitude": 33.76530},
    {"id": 9, "name": "İlahiyat Fakültesi", "zone_code": "ILAHIYAT", "latitude": 41.43175, "longitude": 33.76640},
    {"id": 10, "name": "Turizm Fakültesi", "zone_code": "TURIZM", "latitude": 41.43055, "longitude": 33.76755},
    {"id": 11, "name": "Merkezi Yemekhane ve Sosyal Tesisler", "zone_code": "YEMEK", "latitude": 41.43585, "longitude": 33.76605},
    {"id": 12, "name": "Ay Yıldız Spor ve Yaşam Merkezi", "zone_code": "SPOR", "latitude": 41.43815, "longitude": 33.76545},
    {"id": 13, "name": "Kastamonu Meslek Yüksekokulu (MYO)", "zone_code": "MYO", "latitude": 41.43350, "longitude": 33.76715},
    {"id": 14, "name": "Kastamonu Teknokent", "zone_code": "TEKNO", "latitude": 41.44077, "longitude": 33.76022},
    {"id": 15, "name": "Kuzeykent Kampüs Ana Ring Durağı", "zone_code": "RING", "latitude": 41.43435, "longitude": 33.76355},
]

KASTAMONU_LOCATION_ORDER: dict[str, int] = {
    loc["name"]: idx for idx, loc in enumerate(KASTAMONU_CAMPUS_LOCATIONS)
}

# Harita uzerinde pinlerin ust uste binmemesi icin gorsel koordinatlar az miktarda ayrilmistir;
# Haversine mesafe (%20 konum skoru) hesabinda asagidaki gercek OSM bina merkez koordinatlari kullanilir.
KASTAMONU_TRUE_OSM_COORDS_BY_NAME: dict[str, tuple[float, float]] = {
    "Rektörlük ve Öğrenci İşleri": (41.43420, 33.76524),
    "Bilgehan Bilgili Merkez Kütüphanesi": (41.43591, 33.76432),
    "Mühendislik ve Mimarlık Fakültesi": (41.43835, 33.76360),
    "Fen Fakültesi": (41.43698, 33.76410),
    "Eğitim Fakültesi": (41.42457, 33.77141),
    "İktisadi ve İdari Bilimler Fakültesi (İİBF)": (41.43512, 33.76648),
    "Orman Fakültesi": (41.43719, 33.76618),
    "Sağlık Bilimleri Fakültesi": (41.43310, 33.76518),
    "İlahiyat Fakültesi": (41.43195, 33.76612),
    "Turizm Fakültesi": (41.43072, 33.76725),
    "Merkezi Yemekhane ve Sosyal Tesisler": (41.43582, 33.76565),
    "Ay Yıldız Spor ve Yaşam Merkezi": (41.43808, 33.76518),
    "Kastamonu Meslek Yüksekokulu (MYO)": (41.43333, 33.76600),
    "Kastamonu Teknokent": (41.44077, 33.76022),
    "Kuzeykent Kampüs Ana Ring Durağı": (41.43448, 33.76415),
}
KEY_MARKER_NAME = "Bilgehan Bilgili Merkez Kütüphanesi"
KEY_MARKER_LAT = 41.43591
SECONDARY_MARKER_NAME = "Orman Fakültesi"
SECONDARY_MARKER_LAT = 41.43719
COORD_DRIFT_TOLERANCE = 0.001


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
    key_row = next((row for row in rows if row.get("name") == KEY_MARKER_NAME), None)
    secondary_row = next((row for row in rows if row.get("name") == SECONDARY_MARKER_NAME), None)
    coords_outdated = (
        key_row is None
        or abs(float(key_row.get("latitude") or 0.0) - KEY_MARKER_LAT) > COORD_DRIFT_TOLERANCE
        or secondary_row is None
        or abs(float(secondary_row.get("latitude") or 0.0) - SECONDARY_MARKER_LAT) > COORD_DRIFT_TOLERANCE
    )
    if (
        KEY_MARKER_NAME not in present_names
        or not set(KASTAMONU_LOCATION_ORDER).issubset(present_names)
        or coords_outdated
    ):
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
