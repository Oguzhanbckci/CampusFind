"""Cift yonlu otomatik V1 eslestirme ve akilli bildirim servisi (Faz 2).

PostgREST cift FK belirsizligine (PGRST201) takilmamak icin yalnizca temel
.select(), .eq(), .order(), .limit(), .insert(), .update() cagrilari kullanilir.
"""

from datetime import date
from typing import Any

from fastapi import HTTPException
from supabase import Client

from app.core.config import get_settings
from app.matching.v1_scorer import score_pair_v1
from app.schemas import (
    FieldScoreDetail,
    ItemInput,
    ItemMatchOut,
    ItemOut,
    LocationPoint,
)

ITEM_SELECT = (
    "id,user_id,type,status,title,description,main_category,sub_category,"
    "color,brand,location_id,event_date,photo_url,verification_question,created_at,"
    "location:campus_locations(id,name,zone_code,latitude,longitude),"
    "owner:users(id,full_name,email,is_campus_verified,created_at)"
)


def row_to_item_out(row: dict[str, Any]) -> ItemOut:
    """Convert a Supabase items row dictionary into ItemOut."""
    question = (row.get("verification_question") or "").strip() or None
    payload = dict(row)
    payload["verification_question"] = question
    payload["has_verification_question"] = question is not None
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
        location = LocationPoint(
            name=str(loc_raw["name"]),
            latitude=float(loc_raw["latitude"]),
            longitude=float(loc_raw["longitude"]),
        )

    return ItemInput(
        id=str(row["id"]),
        type=row["type"],
        title=str(row["title"]),
        description=row.get("description"),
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

    source_res = sb.table("items").select(ITEM_SELECT).eq("id", item_id).limit(1).execute()
    if not source_res.data:
        return []

    source_row = source_res.data[0]
    if source_row.get("status") != "ACTIVE":
        return []

    source_type = source_row.get("type")
    opposite_type = "LOST" if source_type == "FOUND" else "FOUND"

    candidates_res = (
        sb.table("items")
        .select(ITEM_SELECT)
        .eq("type", opposite_type)
        .eq("status", "ACTIVE")
        .eq("main_category", source_row["main_category"])
        .limit(200)
        .execute()
    )
    candidates = candidates_res.data or []
    saved_matches: list[dict[str, Any]] = []

    for other_row in candidates:
        if str(other_row["id"]) == str(source_row["id"]):
            continue

        if source_type == "LOST":
            lost_row, found_row = source_row, other_row
        else:
            lost_row, found_row = other_row, source_row

        result = score_pair_v1(
            lost_item=_row_to_item_input(lost_row),
            found_item=_row_to_item_input(found_row),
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
        other_res = sb.table("items").select(ITEM_SELECT).eq("id", other_id).limit(1).execute()
        counterpart = row_to_item_out(other_res.data[0]) if other_res.data else None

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
