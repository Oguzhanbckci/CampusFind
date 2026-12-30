"""Kastamonu Universitesi yerleske yogunluk (hotspot) ve kategori istatistik uc noktalari."""

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends
from supabase import Client

from app.core.config import get_settings
from app.core.deps import require_supabase
from app.core.taxonomy import CATEGORY_TAXONOMY, normalize_code
from app.routers.locations import list_campus_locations
from app.schemas import CampusStatsOut, CategoryStatOut, LocationHotspotOut

router = APIRouter(prefix="/api/v1/stats", tags=["İstatistikler"])


def _parse_iso_dt(raw: Any) -> datetime | None:
    if not raw:
        return None
    text = str(raw).strip().replace("Z", "+00:00")
    try:
        return datetime.fromisoformat(text)
    except ValueError:
        return None


@router.get("/hotspots", response_model=CampusStatsOut)
def get_campus_hotspots(
    sb: Client = Depends(require_supabase),
) -> CampusStatsOut:
    settings = get_settings()
    locations = list_campus_locations()

    items_res = sb.table("items").select("id,type,status,main_category,location_id").execute()
    items = items_res.data or []
    matches_res = sb.table("matches").select("id").execute()
    total_matches = len(matches_res.data or [])

    claims_res = sb.table("claims").select("id,created_at,resolved_at").execute()
    resolution_durations_hours: list[float] = []
    for c in claims_res.data or []:
        started = _parse_iso_dt(c.get("created_at"))
        finished = _parse_iso_dt(c.get("resolved_at"))
        if started and finished and finished >= started:
            resolution_durations_hours.append((finished - started).total_seconds() / 3600.0)

    avg_resolution_hours: float | None = (
        round(sum(resolution_durations_hours) / len(resolution_durations_hours), 1)
        if resolution_durations_hours
        else None
    )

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

    category_buckets: dict[str, CategoryStatOut] = {}
    total_active_lost = 0
    total_active_found = 0
    total_resolved = 0

    legacy_cat_aliases = {
        "canta": "canta_giyim",
        "cuzdan_kart": "kisisel",
    }

    for row in items:
        item_type = row.get("type")
        status = row.get("status")
        loc_id = row.get("location_id")
        raw_cat = normalize_code(str(row.get("main_category") or "")) or "diger"
        cat_code = legacy_cat_aliases.get(raw_cat, raw_cat)

        if cat_code not in category_buckets:
            label = str(CATEGORY_TAXONOMY.get(cat_code, {}).get("label") or cat_code.title())
            category_buckets[cat_code] = CategoryStatOut(category_code=cat_code, label=label)
        cat_stat = category_buckets[cat_code]

        if status == "RESOLVED":
            total_resolved += 1
            cat_stat.resolved_count += 1
        elif status == "ACTIVE":
            if item_type == "LOST":
                total_active_lost += 1
                cat_stat.lost_count += 1
            elif item_type == "FOUND":
                total_active_found += 1
                cat_stat.found_count += 1
        else:
            if item_type == "LOST":
                cat_stat.lost_count += 1
            elif item_type == "FOUND":
                cat_stat.found_count += 1
        cat_stat.total_count = cat_stat.lost_count + cat_stat.found_count + cat_stat.resolved_count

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

    total_items = len(items)
    resolution_rate_percent = round((total_resolved / total_items) * 100.0, 1) if total_items > 0 else 0.0

    for cat_stat in category_buckets.values():
        cat_stat.share_percent = (
            round((cat_stat.total_count / total_items) * 100.0, 1) if total_items > 0 else 0.0
        )
    top_categories = sorted(
        category_buckets.values(),
        key=lambda c: (c.total_count, c.lost_count),
        reverse=True,
    )

    return CampusStatsOut(
        campus_name=settings.campus_name,
        total_active_lost=total_active_lost,
        total_active_found=total_active_found,
        total_resolved=total_resolved,
        total_matches=total_matches,
        resolution_rate_percent=resolution_rate_percent,
        avg_resolution_hours=avg_resolution_hours,
        hotspots=sorted_spots,
        top_categories=top_categories,
    )
