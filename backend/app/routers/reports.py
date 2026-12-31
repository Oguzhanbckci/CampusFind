"""Uygunsuz ilan / talep sikayetleri ve kampus moderasyon uc noktalari."""

import logging
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException
from supabase import Client

from app.core.config import get_settings
from app.core.deps import get_current_user, get_optional_user, require_supabase
from app.schemas import ModerationActionRequest, ReportCreateRequest, ReportOut, UserProfile

logger = logging.getLogger("campusfind.reports")
router = APIRouter(prefix="/api/v1/reports", tags=["Moderasyon & Şikâyet"])

_FALLBACK_REPORTS: list[dict[str, Any]] = []


def _is_missing_reports_table_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "reports" in msg and (
        "does not exist" in msg
        or "could not find the table" in msg
        or "pgrst205" in msg
        or "42p01" in msg
    )


def _require_moderator(
    x_admin_key: str | None = Header(default=None),
    current_user: UserProfile | None = Depends(get_optional_user),
) -> None:
    settings = get_settings()
    if settings.admin_moderation_key:
        if x_admin_key == settings.admin_moderation_key:
            return
        raise HTTPException(status_code=403, detail="Moderasyon yetkisi gerekli.")
    if current_user is not None and current_user.is_campus_verified:
        return
    raise HTTPException(status_code=403, detail="Moderasyon yetkisi gerekli.")


@router.post("", status_code=201, response_model=ReportOut)
def create_report(
    payload: ReportCreateRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ReportOut:
    record = {
        "reporter_id": current_user.id,
        "target_type": payload.target_type,
        "target_id": payload.target_id.strip(),
        "reason": payload.reason,
        "details": (payload.details or "").strip() or None,
        "status": "OPEN",
    }
    try:
        inserted = sb.table("reports").insert(record).execute()
        if inserted.data:
            return ReportOut.model_validate(inserted.data[0])
    except Exception as exc:
        if not _is_missing_reports_table_error(exc):
            raise
        logger.warning("public.reports table missing; using in-memory fallback: %s", exc)

    fallback_row = {
        "id": str(uuid4()),
        **record,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _FALLBACK_REPORTS.append(fallback_row)
    return ReportOut.model_validate(fallback_row)


@router.get("", response_model=list[ReportOut])
def list_reports(
    _mod: None = Depends(_require_moderator),
    sb: Client = Depends(require_supabase),
) -> list[ReportOut]:
    try:
        res = (
            sb.table("reports")
            .select("id,reporter_id,target_type,target_id,reason,details,status,created_at")
            .order("created_at", desc=True)
            .limit(100)
            .execute()
        )
        return [ReportOut.model_validate(row) for row in (res.data or [])]
    except Exception as exc:
        if not _is_missing_reports_table_error(exc):
            raise
        logger.warning("public.reports table missing; returning fallback list: %s", exc)
        return [ReportOut.model_validate(row) for row in reversed(_FALLBACK_REPORTS[-100:])]


@router.patch("/{report_id}/moderate", response_model=ReportOut)
def moderate_report(
    report_id: str,
    payload: ModerationActionRequest,
    _mod: None = Depends(_require_moderator),
    sb: Client = Depends(require_supabase),
) -> ReportOut:
    report_row: dict[str, Any] | None = None
    in_fallback = False

    try:
        res = (
            sb.table("reports")
            .select("id,reporter_id,target_type,target_id,reason,details,status,created_at")
            .eq("id", report_id)
            .limit(1)
            .execute()
        )
        if res.data:
            report_row = dict(res.data[0])
    except Exception as exc:
        if not _is_missing_reports_table_error(exc):
            raise
        in_fallback = True

    if report_row is None:
        match = next((r for r in _FALLBACK_REPORTS if r["id"] == report_id), None)
        if match is not None:
            report_row = match
            in_fallback = True

    if report_row is None:
        raise HTTPException(status_code=404, detail="Şikâyet kaydı bulunamadı.")

    target_type = str(report_row["target_type"])
    target_id = str(report_row["target_id"])

    if payload.action == "REMOVE_ITEM" and target_type == "ITEM":
        try:
            sb.table("items").update({"status": "RESOLVED"}).eq("id", target_id).execute()
        except Exception as exc:
            logger.warning("REMOVE_ITEM failed for %s: %s", target_id, exc)
    elif payload.action == "RESTRICT_USER":
        target_uid: str | None = None
        try:
            if target_type == "ITEM":
                ir = sb.table("items").select("user_id").eq("id", target_id).limit(1).execute()
                if ir.data:
                    target_uid = str(ir.data[0]["user_id"])
            elif target_type == "CLAIM":
                cr = sb.table("claims").select("claimer_id").eq("id", target_id).limit(1).execute()
                if cr.data:
                    target_uid = str(cr.data[0]["claimer_id"])
            if target_uid:
                sb.table("users").update({"flag_status": "RESTRICTED", "trust_score": 15}).eq("id", target_uid).execute()
        except Exception as exc:
            logger.warning("RESTRICT_USER failed for target %s/%s: %s", target_type, target_id, exc)

    new_status = "DISMISSED" if payload.action == "DISMISS" else "RESOLVED"
    report_row["status"] = new_status
    if not in_fallback:
        sb.table("reports").update({"status": new_status}).eq("id", report_id).execute()
    return ReportOut.model_validate(report_row)
