"""Bildirim merkezi uc noktalari (Faz 2)."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from supabase import Client

from app.core.deps import get_current_user, require_supabase
from app.schemas import NotificationOut, UnreadCountOut, UserProfile

router = APIRouter(prefix="/api/v1/notifications", tags=["Bildirimler"])


def _hydrate_notification(
    sb: Client,
    row: dict[str, Any],
    current_user_id: str,
) -> NotificationOut:
    target_item_id: str | None = None
    counterpart_item_id: str | None = None
    percentage: int | None = None

    match_id = row.get("match_id")
    if match_id:
        match_res = (
            sb.table("matches")
            .select("id,lost_item_id,found_item_id,total_score")
            .eq("id", str(match_id))
            .limit(1)
            .execute()
        )
        if match_res.data:
            match_row = match_res.data[0]
            percentage = int(round(float(match_row["total_score"]) * 100))
            lost_id = str(match_row["lost_item_id"])
            found_id = str(match_row["found_item_id"])

            lost_res = sb.table("items").select("id,user_id").eq("id", lost_id).limit(1).execute()
            found_res = sb.table("items").select("id,user_id").eq("id", found_id).limit(1).execute()

            lost_owner = str(lost_res.data[0]["user_id"]) if lost_res.data else None
            found_owner = str(found_res.data[0]["user_id"]) if found_res.data else None

            if lost_owner == current_user_id and found_owner == current_user_id:
                target_item_id = lost_id
                counterpart_item_id = found_id
            elif lost_owner == current_user_id:
                target_item_id = lost_id
                counterpart_item_id = found_id
            elif found_owner == current_user_id:
                target_item_id = found_id
                counterpart_item_id = lost_id
            else:
                target_item_id = lost_id
                counterpart_item_id = found_id

    return NotificationOut(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        match_id=str(match_id) if match_id else None,
        target_item_id=target_item_id,
        counterpart_item_id=counterpart_item_id,
        percentage=percentage,
        title=str(row["title"]),
        body=str(row["body"]),
        is_read=bool(row.get("is_read", False)),
        created_at=row.get("created_at"),
    )


@router.get("", response_model=list[NotificationOut])
def list_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=100),
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> list[NotificationOut]:
    query = (
        sb.table("notifications")
        .select("id,user_id,match_id,title,body,is_read,created_at")
        .eq("user_id", current_user.id)
    )
    if unread_only:
        query = query.eq("is_read", False)

    result = query.order("created_at", desc=True).limit(limit).execute()
    rows = result.data or []
    return [_hydrate_notification(sb, row, current_user.id) for row in rows]


@router.get("/unread-count", response_model=UnreadCountOut)
def get_unread_count(
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> UnreadCountOut:
    result = (
        sb.table("notifications")
        .select("id")
        .eq("user_id", current_user.id)
        .eq("is_read", False)
        .execute()
    )
    return UnreadCountOut(unread_count=len(result.data or []))


@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: str,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> NotificationOut:
    existing = (
        sb.table("notifications")
        .select("id,user_id,match_id,title,body,is_read,created_at")
        .eq("id", notification_id)
        .limit(1)
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Bildirim bulunamadı.")

    row = existing.data[0]
    if str(row["user_id"]) != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Bu bildirimi güncelleme yetkiniz yok.",
        )

    sb.table("notifications").update({"is_read": True}).eq("id", notification_id).execute()
    row["is_read"] = True
    return _hydrate_notification(sb, row, current_user.id)


@router.post("/read-all", response_model=UnreadCountOut)
def mark_all_notifications_read(
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> UnreadCountOut:
    sb.table("notifications").update({"is_read": True}).eq("user_id", current_user.id).eq(
        "is_read", False
    ).execute()
    return UnreadCountOut(unread_count=0)
