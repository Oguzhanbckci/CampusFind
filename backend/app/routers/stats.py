"""Kastamonu Universitesi yerleske yogunluk (hotspot) ve istatistik uc noktalari."""

from fastapi import APIRouter, Depends
from supabase import Client

from app.core.config import get_settings
from app.core.deps import require_supabase
from app.routers.locations import list_campus_locations
from app.schemas import CampusStatsOut, LocationHotspotOut

router = APIRouter(prefix="/api/v1/stats", tags=["İstatistikler"])


@router.get("/hotspots", response_model=CampusStatsOut)
def get_campus_hotspots(
    sb: Client = Depends(require_supabase),
) -> CampusStatsOut:
    settings = get_settings()
    locations = list_campus_locations()

    items_res = sb.table("items").select("id,type,status,location_id").execute()
    items = items_res.data or []
    matches_res = sb.table("matches").select("id").execute()
    total_matches = len(matches_res.data or [])

    buckets: dict[int, LocationHotspotOut] = {
        loc.id: LocationHotspotOut(
            location_id=loc.id,
            name=loc.name,
            zone_code=loc.zone_code,
            latitude=loc.latitude,
            longitude=loc.longitude,
        )
        for loc in locations
    }

    total_active_lost = 0
    total_active_found = 0
    total_resolved = 0

    for row in items:
        item_type = row.get("type")
        status = row.get("status")
        loc_id = row.get("location_id")

        if status == "RESOLVED":
            total_resolved += 1
        elif status == "ACTIVE":
            if item_type == "LOST":
                total_active_lost += 1
            elif item_type == "FOUND":
                total_active_found += 1

        if loc_id is not None and int(loc_id) in buckets:
            spot = buckets[int(loc_id)]
            if status == "RESOLVED":
                spot.resolved_count += 1
            elif item_type == "LOST":
                spot.lost_count += 1
            elif item_type == "FOUND":
                spot.found_count += 1
            spot.total_count = spot.lost_count + spot.found_count + spot.resolved_count

    sorted_spots = sorted(
        buckets.values(),
        key=lambda s: (s.lost_count + s.found_count, s.total_count),
        reverse=True,
    )

    return CampusStatsOut(
        campus_name=settings.campus_name,
        total_active_lost=total_active_lost,
        total_active_found=total_active_found,
        total_resolved=total_resolved,
        total_matches=total_matches,
        hotspots=sorted_spots,
    )
