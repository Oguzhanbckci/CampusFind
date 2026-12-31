"""Cift yonlu otomatik V1 eslestirme ve akilli bildirim servisi (Faz 2).

PostgREST cift FK belirsizligine (PGRST201) takilmamak icin yalnizca temel
.select(), .eq(), .order(), .limit(), .insert(), .update() cagrilari kullanilir.
"""

import logging
import re
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from supabase import Client

from app.core.config import get_settings
from app.matching.v1_scorer import score_pair_v1
from app.matching.v2_scorer import score_pair_v2_hybrid
from app.matching.v2_visual import parse_pgvector, try_encode_text
from app.routers.locations import KASTAMONU_TRUE_OSM_COORDS_BY_NAME
from app.schemas import (
    CustodyType,
    FieldScoreDetail,
    ItemInput,
    ItemMatchOut,
    ItemOut,
    LocationPoint,
)

logger = logging.getLogger("campusfind.matching")
_LAST_EXPIRY_SWEEP_TS: float = 0.0
_EXPIRY_SWEEP_INTERVAL_SECONDS = 600.0

# KVKK (A3): Herkese acik ilan yanitlarinda owner.email dondurulmez!
ITEM_SELECT_V2 = (
    "id,user_id,type,status,title,description,main_category,sub_category,"
    "color,brand,location_id,event_date,photo_url,verification_question,"
    "custody_type,custody_note,image_embedding,created_at,"
    "location:campus_locations(id,name,zone_code,latitude,longitude),"
    "owner:users(id,full_name,is_campus_verified)"
)

ITEM_SELECT = (
    "id,user_id,type,status,title,description,main_category,sub_category,"
    "color,brand,location_id,event_date,photo_url,verification_question,"
    "custody_type,custody_note,created_at,"
    "location:campus_locations(id,name,zone_code,latitude,longitude),"
    "owner:users(id,full_name,is_campus_verified)"
)

ITEM_SELECT_LEGACY = (
    "id,user_id,type,status,title,description,main_category,sub_category,"
    "color,brand,location_id,event_date,photo_url,verification_question,created_at,"
    "location:campus_locations(id,name,zone_code,latitude,longitude),"
    "owner:users(id,full_name,is_campus_verified)"
)

_CUSTODY_PREFIX_RE = re.compile(r"^\[EMANET:(WITH_FINDER|BUILDING_DESK|CAMPUS_SECURITY)(?:\|([^\]]*))?\]\s*")
_VALID_CUSTODY: set[str] = {"WITH_FINDER", "BUILDING_DESK", "CAMPUS_SECURITY"}


def encode_legacy_custody_description(
    description: str | None,
    custody_type: str,
    custody_note: str | None,
) -> str | None:
    """Encode custody info as a description prefix when 003 SQL columns are not migrated yet."""
    cleaned_desc = strip_legacy_custody_prefix(description) or ""
    if custody_type == "WITH_FINDER" and not (custody_note or "").strip():
        return cleaned_desc or None
    note = (custody_note or "").strip().replace("]", "")
    prefix = f"[EMANET:{custody_type}|{note}]" if note else f"[EMANET:{custody_type}]"
    return f"{prefix} {cleaned_desc}".strip()


def strip_legacy_custody_prefix(description: str | None) -> str | None:
    if not description:
        return None
    stripped = _CUSTODY_PREFIX_RE.sub("", description).strip()
    return stripped or None


def extract_custody_fields(row: dict[str, Any]) -> tuple[CustodyType, str | None, str | None]:
    """Return (custody_type, custody_note, clean_description) with legacy prefix fallback."""
    raw_desc = row.get("description")
    col_type = row.get("custody_type")
    col_note = (row.get("custody_note") or "").strip() or None

    if col_type in _VALID_CUSTODY:
        return col_type, col_note, strip_legacy_custody_prefix(raw_desc) if raw_desc else None

    if isinstance(raw_desc, str):
        match = _CUSTODY_PREFIX_RE.match(raw_desc)
        if match:
            parsed_type = match.group(1)
            parsed_note = (match.group(2) or "").strip() or None
            cleaned = raw_desc[match.end() :].strip() or None
            return parsed_type, parsed_note, cleaned  # type: ignore[return-value]

    return "WITH_FINDER", col_note, raw_desc


def _is_missing_custody_column_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return (
        "custody_type" in msg
        or "custody_note" in msg
        or "image_embedding" in msg
        or "pgrst204" in msg
    )


def select_items_safe(
    sb: Client,
    filters: list[tuple[str, Any]] | None = None,
    *,
    in_filters: list[tuple[str, list[Any]]] | None = None,
    order_col: str | None = None,
    order_desc: bool = False,
    limit: int | None = None,
    offset: int = 0,
) -> list[dict[str, Any]]:
    """Run items select using ITEM_SELECT_V2, falling back cleanly if optional columns are missing."""
    for _col, vals in in_filters or []:
        if not vals:
            return []

    for select_str in (ITEM_SELECT_V2, ITEM_SELECT, ITEM_SELECT_LEGACY):
        try:
            q = sb.table("items").select(select_str)
            for col, val in filters or []:
                q = q.eq(col, val)
            for col, vals in in_filters or []:
                q = q.in_(col, vals)
            if order_col:
                q = q.order(order_col, desc=order_desc)
            if offset > 0 and limit is not None:
                q = q.range(offset, offset + limit - 1)
            elif limit is not None:
                q = q.limit(limit)
            res = q.execute()
            return res.data or []
        except Exception as exc:
            if select_str != ITEM_SELECT_LEGACY and _is_missing_custody_column_error(exc):
                logger.debug("Fallback items select due to missing optional column: %s", exc)
                continue
            raise
    return []


def archive_expired_active_items(
    sb: Client,
    max_age_days: int | None = None,
    *,
    force: bool = False,
) -> int:
    """Archive ACTIVE items older than item_expiry_days (default 30) and notify owners."""
    global _LAST_EXPIRY_SWEEP_TS
    now_ts = time.time()
    if not force and (now_ts - _LAST_EXPIRY_SWEEP_TS) < _EXPIRY_SWEEP_INTERVAL_SECONDS:
        return 0
    _LAST_EXPIRY_SWEEP_TS = now_ts

    eff_days = max_age_days if max_age_days is not None else get_settings().item_expiry_days
    cutoff = datetime.now(timezone.utc) - timedelta(days=eff_days)
    active_rows = select_items_safe(sb, [("status", "ACTIVE")], limit=200)
    archived = 0

    for row in active_rows:
        item_dt: datetime | None = None
        raw_created = str(row.get("created_at") or "").strip().replace("Z", "+00:00")
        if raw_created:
            try:
                item_dt = datetime.fromisoformat(raw_created)
            except ValueError:
                item_dt = None
        if item_dt is None:
            raw_event = str(row.get("event_date") or "").strip()[:10]
            if raw_event:
                try:
                    d = date.fromisoformat(raw_event)
                    item_dt = datetime(d.year, d.month, d.day, tzinfo=timezone.utc)
                except ValueError:
                    item_dt = None
        if item_dt is None:
            continue
        if item_dt.tzinfo is None:
            item_dt = item_dt.replace(tzinfo=timezone.utc)

        if item_dt < cutoff:
            item_id = str(row["id"])
            sb.table("items").update({"status": "RESOLVED"}).eq("id", item_id).execute()
            try:
                create_notification_if_missing(
                    sb=sb,
                    user_id=str(row["user_id"]),
                    match_id=None,
                    title=f"İlan Süresi Doldu ({eff_days} Gün)",
                    body=(
                        f"“{row.get('title') or 'Eşya'}” ilanınız {eff_days} günü doldurduğu için "
                        "arşivlendi. Hâlâ arıyorsanız İlanlarım bölümünden yeniden aktif edebilirsiniz."
                    ),
                )
            except Exception as exc:
                logger.warning("Expiry notification failed for item %s: %s", item_id, exc)
            archived += 1

    return archived


def row_to_item_out(row: dict[str, Any]) -> ItemOut:
    """Convert a Supabase items row dictionary into ItemOut (without leaking owner.email)."""
    question = (row.get("verification_question") or "").strip() or None
    custody_type, custody_note, clean_desc = extract_custody_fields(row)
    payload = dict(row)
    payload["description"] = clean_desc
    payload["custody_type"] = custody_type
    payload["custody_note"] = custody_note
    payload["verification_question"] = question
    payload["has_verification_question"] = question is not None

    owner_raw = payload.get("owner")
    if isinstance(owner_raw, dict):
        payload["owner"] = {
            "id": str(owner_raw.get("id") or ""),
            "full_name": str(owner_raw.get("full_name") or "Kullanıcı"),
            "is_campus_verified": bool(owner_raw.get("is_campus_verified", False)),
        }
    return ItemOut.model_validate(payload)


def _row_to_item_input(row: dict[str, Any]) -> ItemInput:
    raw_date = row.get("event_date")
    if isinstance(raw_date, date):
        parsed_date = raw_date
    else:
        parsed_date = date.fromisoformat(str(raw_date)[:10])

    loc_raw = row.get("location")
    location: LocationPoint | None = None
    if isinstance(loc_raw, dict) and loc_raw.get("name") is not None:
        loc_name = str(loc_raw["name"])
        true_lat, true_lng = KASTAMONU_TRUE_OSM_COORDS_BY_NAME.get(
            loc_name,
            (float(loc_raw["latitude"]), float(loc_raw["longitude"])),
        )
        location = LocationPoint(
            name=loc_name,
            latitude=true_lat,
            longitude=true_lng,
        )

    _, _, clean_desc = extract_custody_fields(row)
    return ItemInput(
        id=str(row["id"]),
        type=row["type"],
        title=str(row["title"]),
        description=clean_desc,
        main_category=str(row["main_category"]),
        sub_category=row.get("sub_category"),
        color=row.get("color"),
        brand=row.get("brand"),
        location=location,
        event_date=parsed_date,
        photo_url=row.get("photo_url"),
    )


def _decision_from_score(score: float) -> str:
    settings = get_settings()
    if score >= settings.match_notify_threshold:
        return "NOTIFY"
    if score >= settings.match_candidate_threshold:
        return "CANDIDATE"
    return "IGNORE"


def create_notification_if_missing(
    sb: Client,
    user_id: str,
    match_id: str | None,
    title: str,
    body: str,
) -> None:
    if match_id:
        existing = (
            sb.table("notifications")
            .select("id")
            .eq("user_id", user_id)
            .eq("match_id", match_id)
            .limit(1)
            .execute()
        )
        if existing.data:
            return

    sb.table("notifications").insert(
        {
            "user_id": user_id,
            "match_id": match_id,
            "title": title,
            "body": body,
            "is_read": False,
        }
    ).execute()


def run_matching_for_item(sb: Client, item_id: str) -> list[dict[str, Any]]:
    """Scan opposite active items in the same main category, upsert matches and notify."""
    settings = get_settings()

    source_rows = select_items_safe(sb, [("id", item_id)], limit=1)
    if not source_rows:
        return []

    source_row = source_rows[0]
    if source_row.get("status") != "ACTIVE":
        return []

    source_type = source_row.get("type")
    opposite_type = "LOST" if source_type == "FOUND" else "FOUND"

    candidates = select_items_safe(
        sb,
        [
            ("type", opposite_type),
            ("status", "ACTIVE"),
            ("main_category", source_row["main_category"]),
        ],
        limit=200,
    )
    saved_matches: list[dict[str, Any]] = []

    for other_row in candidates:
        if str(other_row["id"]) == str(source_row["id"]):
            continue

        if source_type == "LOST":
            lost_row, found_row = source_row, other_row
        else:
            lost_row, found_row = other_row, source_row

        lost_item_in = _row_to_item_input(lost_row)
        found_item_in = _row_to_item_input(found_row)
        lost_img_emb = parse_pgvector(lost_row.get("image_embedding"))
        found_img_emb = parse_pgvector(found_row.get("image_embedding"))

        if lost_img_emb is not None or found_img_emb is not None:
            lost_txt_emb = (
                try_encode_text(f"{lost_item_in.title} {lost_item_in.description or ''}")
                if lost_img_emb is None
                else None
            )
            found_txt_emb = (
                try_encode_text(f"{found_item_in.title} {found_item_in.description or ''}")
                if found_img_emb is None
                else None
            )
            result = score_pair_v2_hybrid(
                lost_item=lost_item_in,
                found_item=found_item_in,
                lost_image_embedding=lost_img_emb,
                found_image_embedding=found_img_emb,
                lost_text_embedding=lost_txt_emb,
                found_text_embedding=found_txt_emb,
                notify_threshold=settings.match_notify_threshold,
                candidate_threshold=settings.match_candidate_threshold,
            )
        else:
            result = score_pair_v1(
                lost_item=lost_item_in,
                found_item=found_item_in,
                notify_threshold=settings.match_notify_threshold,
                candidate_threshold=settings.match_candidate_threshold,
            )

        if result.total_score < settings.match_candidate_threshold:
            continue

        lost_id = str(lost_row["id"])
        found_id = str(found_row["id"])
        breakdown_json = {
            key: detail.model_dump() for key, detail in result.breakdown.items()
        }

        existing_match = (
            sb.table("matches")
            .select("id,status")
            .eq("lost_item_id", lost_id)
            .eq("found_item_id", found_id)
            .limit(1)
            .execute()
        )

        match_data = {
            "total_score": result.total_score,
            "confidence_ratio": result.confidence_ratio,
            "score_breakdown": breakdown_json,
            "algorithm_version": result.algorithm_version,
        }

        if existing_match.data:
            match_id = str(existing_match.data[0]["id"])
            updated = (
                sb.table("matches")
                .update(match_data)
                .eq("id", match_id)
                .execute()
            )
            saved_row = updated.data[0] if updated.data else {**existing_match.data[0], **match_data}
        else:
            inserted = (
                sb.table("matches")
                .insert(
                    {
                        "lost_item_id": lost_id,
                        "found_item_id": found_id,
                        "status": "PENDING",
                        **match_data,
                    }
                )
                .execute()
            )
            if not inserted.data:
                continue
            saved_row = inserted.data[0]
            match_id = str(saved_row["id"])

        saved_matches.append(saved_row)

        if result.decision == "NOTIFY":
            other_user_id = str(other_row["user_id"])
            source_user_id = str(source_row["user_id"])

            create_notification_if_missing(
                sb=sb,
                user_id=other_user_id,
                match_id=match_id,
                title=f"%{result.percentage} Eşleşme Bulundu!",
                body=(
                    f"“{other_row['title']}” ilanınız, "
                    f"“{source_row['title']}” ilanı ile %{result.percentage} oranında eşleşti."
                ),
            )

            if source_user_id != other_user_id:
                create_notification_if_missing(
                    sb=sb,
                    user_id=source_user_id,
                    match_id=match_id,
                    title=f"İlanınız İçin %{result.percentage} Eşleşme!",
                    body=(
                        f"“{source_row['title']}” ilanınız, "
                        f"mevcut “{other_row['title']}” ilanı ile %{result.percentage} oranında eşleşti."
                    ),
                )

    return saved_matches


def list_matches_for_item(sb: Client, item_id: str) -> list[ItemMatchOut]:
    """List persisted matches for an item ordered by score descending."""
    item_res = sb.table("items").select("id,type").eq("id", item_id).limit(1).execute()
    if not item_res.data:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")

    item_type = item_res.data[0]["type"]
    fk_column = "lost_item_id" if item_type == "LOST" else "found_item_id"
    other_fk_column = "found_item_id" if item_type == "LOST" else "lost_item_id"

    matches_res = (
        sb.table("matches")
        .select(
            "id,lost_item_id,found_item_id,total_score,confidence_ratio,"
            "score_breakdown,algorithm_version,status,created_at"
        )
        .eq(fk_column, item_id)
        .order("total_score", desc=True)
        .execute()
    )
    match_rows = matches_res.data or []
    results: list[ItemMatchOut] = []

    for row in match_rows:
        other_id = str(row[other_fk_column])
        other_rows = select_items_safe(sb, [("id", other_id)], limit=1)
        counterpart = row_to_item_out(other_rows[0]) if other_rows else None

        score_val = float(row["total_score"])
        raw_breakdown = row.get("score_breakdown") or {}
        breakdown = {
            k: FieldScoreDetail.model_validate(v)
            for k, v in raw_breakdown.items()
            if isinstance(v, dict)
        }

        results.append(
            ItemMatchOut(
                id=str(row["id"]),
                lost_item_id=str(row["lost_item_id"]),
                found_item_id=str(row["found_item_id"]),
                total_score=score_val,
                percentage=int(round(score_val * 100)),
                confidence_ratio=float(row["confidence_ratio"]),
                decision=_decision_from_score(score_val),  # type: ignore[arg-type]
                algorithm_version=str(row.get("algorithm_version") or "v1_rule"),
                status=row.get("status") or "PENDING",
                score_breakdown=breakdown,
                counterpart_item=counterpart,
                created_at=row.get("created_at"),
            )
        )

    return results
