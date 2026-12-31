"""Sahiplik dogrulama talepleri, onayli sohbet, QR/kod teslim ve Anti-Abuse entegrasyonu (Faz 3-4)."""

import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from supabase import Client

from app.core.config import get_settings
from app.matching.v1_scorer import score_pair_v1
from app.schemas import (
    ClaimCreateRequest,
    ClaimOut,
    ClaimPartyOut,
    MessageOut,
    UserProfile,
)
from app.services.matching_service import _row_to_item_input, row_to_item_out, select_items_safe
from app.services.trust_service import (
    build_claimer_warning,
    compute_user_trust,
    enforce_claim_rate_limit,
)

logger = logging.getLogger("campusfind.claims")
MAX_HANDOVER_ATTEMPTS = 5
STALE_CLAIM_DAYS = 7
_HANDOVER_FAILED_ATTEMPTS: dict[str, int] = {}


def _fetch_party(
    sb: Client,
    user_id: str,
    *,
    include_trust_warning: bool = False,
) -> ClaimPartyOut | None:
    row: dict[str, Any] | None = None
    for cols in (
        "id,full_name,is_campus_verified,avatar_url",
        "id,full_name,is_campus_verified",
    ):
        try:
            res = sb.table("users").select(cols).eq("id", user_id).limit(1).execute()
            if res.data:
                row = dict(res.data[0])
            break
        except Exception as exc:
            if "avatar_url" in cols and "avatar_url" in str(exc).lower():
                continue
            raise
    if not row:
        return None
    trust_score = 100
    flag_status = "NONE"
    warning: str | None = None

    if include_trust_warning:
        trust = compute_user_trust(sb, user_id, persist=False)
        trust_score = trust.trust_score
        flag_status = trust.flag_status
        warning = build_claimer_warning(trust)

    return ClaimPartyOut(
        id=str(row["id"]),
        full_name=str(row.get("full_name") or "Kullanıcı"),
        is_campus_verified=bool(row.get("is_campus_verified", False)),
        avatar_url=row.get("avatar_url"),
        trust_score=trust_score,
        flag_status=flag_status,  # type: ignore[arg-type]
        trust_warning=warning,
    )


def _fetch_user_name(sb: Client, user_id: str) -> str:
    res = (
        sb.table("users")
        .select("id,full_name")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        return "Kullanıcı"
    return str(res.data[0].get("full_name") or "Kullanıcı")


def _fetch_item_row(sb: Client, item_id: str) -> dict[str, Any] | None:
    rows = select_items_safe(sb, [("id", item_id)], limit=1)
    return rows[0] if rows else None


def _fetch_match_row(sb: Client, match_id: str) -> dict[str, Any] | None:
    res = (
        sb.table("matches")
        .select("id,lost_item_id,found_item_id,total_score,confidence_ratio,status")
        .eq("id", match_id)
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None


def _send_event_notification(
    sb: Client,
    user_id: str,
    match_id: str,
    title: str,
    body: str,
) -> None:
    sb.table("notifications").insert(
        {
            "user_id": user_id,
            "match_id": match_id,
            "title": title,
            "body": body,
            "is_read": False,
        }
    ).execute()


def hydrate_claim(sb: Client, claim_row: dict[str, Any], viewer_id: str) -> ClaimOut:
    """Hydrate claim row with KVKK-safe parties and finder-only trust warning."""
    match_row = _fetch_match_row(sb, str(claim_row["match_id"]))
    lost_row = _fetch_item_row(sb, str(match_row["lost_item_id"])) if match_row else None
    found_row = _fetch_item_row(sb, str(match_row["found_item_id"])) if match_row else None

    claimer_id = str(claim_row["claimer_id"])
    finder_id = str(found_row["user_id"]) if found_row else ""

    resolved_at = claim_row.get("resolved_at")
    is_resolved = resolved_at is not None

    # Anti-Fraud kurali: teslim kodu teslim edilene kadar yalnizca kaybedene gosterilir
    raw_code = (claim_row.get("handover_code") or "").strip() or None
    visible_code = raw_code if (viewer_id == claimer_id or is_resolved) else None

    verification_question = (
        (found_row.get("verification_question") or "").strip() or None if found_row else None
    )

    # Guven uyarisi bulan kisiye veya talep sahibinin kendi profilinde gorunur
    show_trust = viewer_id == finder_id or viewer_id == claimer_id

    claim_id_str = str(claim_row["id"])
    msgs_res = (
        sb.table("messages")
        .select("id,sender_id,content,created_at")
        .eq("claim_id", claim_id_str)
        .order("created_at", desc=True)
        .execute()
    )
    msg_rows = msgs_res.data or []
    latest_msg = msg_rows[0] if msg_rows else None

    return ClaimOut(
        id=claim_id_str,
        match_id=str(claim_row["match_id"]),
        claimer_id=claimer_id,
        finder_id=finder_id,
        claimer=_fetch_party(sb, claimer_id, include_trust_warning=show_trust),
        finder=_fetch_party(sb, finder_id, include_trust_warning=False) if finder_id else None,
        lost_item=row_to_item_out(lost_row) if lost_row else None,
        found_item=row_to_item_out(found_row) if found_row else None,
        verification_question=verification_question,
        verification_answer=claim_row.get("verification_answer"),
        status=claim_row.get("status") or "PENDING",
        handover_code=visible_code,
        is_resolved=is_resolved,
        resolved_at=resolved_at,
        last_message=str(latest_msg["content"]) if latest_msg else None,
        last_message_at=latest_msg.get("created_at") if latest_msg else None,
        last_message_sender_id=str(latest_msg["sender_id"]) if latest_msg else None,
        message_count=len(msg_rows),
        created_at=claim_row.get("created_at"),
    )


def _get_claim_with_parties(
    sb: Client,
    claim_id: str,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any] | None, dict[str, Any] | None]:
    claim_res = (
        sb.table("claims")
        .select(
            "id,match_id,claimer_id,verification_answer,status,handover_code,resolved_at,created_at"
        )
        .eq("id", claim_id)
        .limit(1)
        .execute()
    )
    if not claim_res.data:
        raise HTTPException(status_code=404, detail="Sahiplik talebi bulunamadı.")
    claim_row = claim_res.data[0]
    match_row = _fetch_match_row(sb, str(claim_row["match_id"]))
    if not match_row:
        raise HTTPException(status_code=404, detail="Bağlı eşleşme bulunamadı.")
    lost_row = _fetch_item_row(sb, str(match_row["lost_item_id"]))
    found_row = _fetch_item_row(sb, str(match_row["found_item_id"]))
    return claim_row, match_row, lost_row, found_row


def _resolve_or_create_match_for_found_item(
    sb: Client,
    current_user: UserProfile,
    found_item_id: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    settings = get_settings()
    found_row = _fetch_item_row(sb, found_item_id)
    if not found_row:
        raise HTTPException(status_code=404, detail="Bulundu ilanı bulunamadı.")
    if found_row.get("type") != "FOUND":
        raise HTTPException(status_code=400, detail="Sahiplik talebi yalnızca BULUNDU ilanları için açılabilir.")

    # 1. Kullanicinin bu found ilanla mevcut eslesmesi var mi?
    existing_matches = (
        sb.table("matches")
        .select("id,lost_item_id,found_item_id,total_score,confidence_ratio,status")
        .eq("found_item_id", found_item_id)
        .execute()
    )
    for m in existing_matches.data or []:
        lost_row = _fetch_item_row(sb, str(m["lost_item_id"]))
        if lost_row and str(lost_row["user_id"]) == current_user.id:
            return m, found_row

    # 2. Kullanicinin ayni ana kategoride aktif LOST ilani varsa onunla gercek V1 skorla bagla
    user_lost_rows = select_items_safe(
        sb,
        [
            ("user_id", current_user.id),
            ("type", "LOST"),
            ("status", "ACTIVE"),
            ("main_category", found_row["main_category"]),
        ],
        limit=1,
    )
    computed_score = 0.45
    computed_confidence = 0.50
    computed_breakdown: dict[str, Any] = {}
    algo_version = "direct_claim"

    if user_lost_rows:
        lost_row = user_lost_rows[0]
        lost_id = str(lost_row["id"])
        scored = score_pair_v1(
            lost_item=_row_to_item_input(lost_row),
            found_item=_row_to_item_input(found_row),
            notify_threshold=settings.match_notify_threshold,
            candidate_threshold=settings.match_candidate_threshold,
        )
        computed_score = scored.total_score
        computed_confidence = scored.confidence_ratio
        computed_breakdown = {k: v.model_dump() for k, v in scored.breakdown.items()}
        algo_version = scored.algorithm_version
    else:
        # 3. Yoksa dogrudan talep amacli hafif kayit ac ve dusuk baslangic skoru (0.45) ata
        inserted_lost = (
            sb.table("items")
            .insert(
                {
                    "user_id": current_user.id,
                    "type": "LOST",
                    "status": "CLAIMED",
                    "title": f"Sahiplik Talebi: {found_row['title']}",
                    "description": "Doğrudan bulundu ilanı üzerinden açılan sahiplik talebi.",
                    "main_category": found_row["main_category"],
                    "sub_category": found_row.get("sub_category"),
                    "color": found_row.get("color"),
                    "brand": found_row.get("brand"),
                    "location_id": found_row.get("location_id"),
                    "event_date": found_row["event_date"],
                }
            )
            .execute()
        )
        lost_id = str(inserted_lost.data[0]["id"])

    existing_pair = (
        sb.table("matches")
        .select("id,lost_item_id,found_item_id,total_score,confidence_ratio,status")
        .eq("lost_item_id", lost_id)
        .eq("found_item_id", found_item_id)
        .limit(1)
        .execute()
    )
    if existing_pair.data:
        return existing_pair.data[0], found_row

    inserted_match = (
        sb.table("matches")
        .insert(
            {
                "lost_item_id": lost_id,
                "found_item_id": found_item_id,
                "total_score": computed_score,
                "confidence_ratio": computed_confidence,
                "score_breakdown": computed_breakdown,
                "algorithm_version": algo_version,
                "status": "PENDING",
            }
        )
        .execute()
    )
    return inserted_match.data[0], found_row


def create_claim(sb: Client, current_user: UserProfile, payload: ClaimCreateRequest) -> ClaimOut:
    if not payload.match_id and not payload.found_item_id:
        raise HTTPException(
            status_code=422,
            detail="match_id veya found_item_id alanlarından biri zorunludur.",
        )

    # Anti-Abuse gunluk talep limiti kontrolu (NONE: 5, WATCH: 2, RESTRICTED: 1)
    enforce_claim_rate_limit(sb, current_user.id)

    if payload.match_id:
        match_row = _fetch_match_row(sb, payload.match_id)
        if not match_row:
            raise HTTPException(status_code=404, detail="Eşleşme bulunamadı.")
        found_row = _fetch_item_row(sb, str(match_row["found_item_id"]))
        if not found_row:
            raise HTTPException(status_code=404, detail="Bulundu ilanı bulunamadı.")
    else:
        match_row, found_row = _resolve_or_create_match_for_found_item(
            sb, current_user, str(payload.found_item_id)
        )

    if found_row.get("status") == "RESOLVED":
        raise HTTPException(status_code=400, detail="Bu eşya zaten teslim edilmiş.")

    question = (found_row.get("verification_question") or "").strip()
    answer = (payload.verification_answer or "").strip() or None
    if question and not answer:
        raise HTTPException(
            status_code=422,
            detail="Lütfen doğrulama sorusunu yanıtlayın.",
        )

    match_id = str(match_row["id"])
    existing_claims = (
        sb.table("claims")
        .select(
            "id,match_id,claimer_id,verification_answer,status,handover_code,resolved_at,created_at"
        )
        .eq("match_id", match_id)
        .eq("claimer_id", current_user.id)
        .execute()
    )
    for c in existing_claims.data or []:
        if c.get("status") in {"PENDING", "APPROVED"}:
            return hydrate_claim(sb, c, current_user.id)

    inserted = (
        sb.table("claims")
        .insert(
            {
                "match_id": match_id,
                "claimer_id": current_user.id,
                "verification_answer": answer,
                "status": "PENDING",
                "handover_code": None,
            }
        )
        .execute()
    )
    claim_row = inserted.data[0]
    compute_user_trust(sb, current_user.id, persist=True)

    finder_id = str(found_row["user_id"])
    _send_event_notification(
        sb=sb,
        user_id=finder_id,
        match_id=match_id,
        title="Yeni Sahiplik Talebi!",
        body=f"{current_user.full_name}, “{found_row['title']}” ilanınız için sahiplik doğrulama talebi gönderdi.",
    )

    return hydrate_claim(sb, claim_row, current_user.id)


def _restore_claim_items_to_active(
    sb: Client,
    match_row: dict[str, Any] | None,
    lost_row: dict[str, Any] | None,
    found_row: dict[str, Any] | None,
) -> None:
    if match_row:
        sb.table("matches").update({"status": "PENDING"}).eq("id", str(match_row["id"])).execute()
    if found_row and found_row.get("status") == "CLAIMED":
        sb.table("items").update({"status": "ACTIVE"}).eq("id", str(found_row["id"])).execute()
    if lost_row and lost_row.get("status") == "CLAIMED":
        if not str(lost_row.get("title") or "").startswith("Sahiplik Talebi: "):
            sb.table("items").update({"status": "ACTIVE"}).eq("id", str(lost_row["id"])).execute()


def release_stale_approved_claims(sb: Client, stale_days: int = STALE_CLAIM_DAYS) -> int:
    """Automatically release APPROVED claims older than stale_days back to ACTIVE so items never hang forever."""
    res = (
        sb.table("claims")
        .select("id,match_id,status,resolved_at,created_at")
        .eq("status", "APPROVED")
        .execute()
    )
    cutoff = datetime.now(timezone.utc) - timedelta(days=stale_days)
    released = 0
    for row in res.data or []:
        if row.get("resolved_at") is not None:
            continue
        raw_created = str(row.get("created_at") or "").strip().replace("Z", "+00:00")
        if not raw_created:
            continue
        try:
            created_dt = datetime.fromisoformat(raw_created)
            if created_dt.tzinfo is None:
                created_dt = created_dt.replace(tzinfo=timezone.utc)
        except ValueError:
            continue
        if created_dt < cutoff:
            cid = str(row["id"])
            m_row = _fetch_match_row(sb, str(row["match_id"]))
            l_row = _fetch_item_row(sb, str(m_row["lost_item_id"])) if m_row else None
            f_row = _fetch_item_row(sb, str(m_row["found_item_id"])) if m_row else None
            sb.table("claims").update({"status": "REJECTED"}).eq("id", cid).execute()
            _restore_claim_items_to_active(sb, m_row, l_row, f_row)
            released += 1
    return released


def _batch_fetch_users(sb: Client, user_ids: list[str]) -> dict[str, dict[str, Any]]:
    unique_ids = list({uid for uid in user_ids if uid})
    if not unique_ids:
        return {}
    for cols in (
        "id,full_name,is_campus_verified,avatar_url",
        "id,full_name,is_campus_verified",
    ):
        try:
            res = sb.table("users").select(cols).in_("id", unique_ids).execute()
            return {str(r["id"]): dict(r) for r in (res.data or [])}
        except Exception as exc:
            if "avatar_url" in cols and "avatar_url" in str(exc).lower():
                logger.debug("users.avatar_url missing, falling back: %s", exc)
                continue
            raise
    return {}


def list_claims_for_user(sb: Client, current_user: UserProfile) -> list[ClaimOut]:
    """Fetch user's claims without N+1 queries using batched .in_() lookups."""
    try:
        release_stale_approved_claims(sb)
    except Exception as exc:
        logger.warning("Stale claim sweep failed: %s", exc)

    my_found_rows = select_items_safe(
        sb,
        [("user_id", current_user.id), ("type", "FOUND")],
        limit=200,
    )
    item_by_id: dict[str, dict[str, Any]] = {str(r["id"]): r for r in my_found_rows}
    my_found_ids = list(item_by_id.keys())

    match_by_id: dict[str, dict[str, Any]] = {}
    if my_found_ids:
        m_res = (
            sb.table("matches")
            .select("id,lost_item_id,found_item_id,total_score,confidence_ratio,status")
            .in_("found_item_id", my_found_ids)
            .execute()
        )
        for m in m_res.data or []:
            match_by_id[str(m["id"])] = m

    claim_cols = (
        "id,match_id,claimer_id,verification_answer,status,handover_code,resolved_at,created_at"
    )
    claims_by_id: dict[str, dict[str, Any]] = {}

    c_as_claimer = (
        sb.table("claims")
        .select(claim_cols)
        .eq("claimer_id", current_user.id)
        .execute()
    )
    for row in c_as_claimer.data or []:
        claims_by_id[str(row["id"])] = row

    if match_by_id:
        c_as_finder = (
            sb.table("claims")
            .select(claim_cols)
            .in_("match_id", list(match_by_id.keys()))
            .execute()
        )
        for row in c_as_finder.data or []:
            claims_by_id[str(row["id"])] = row

    if not claims_by_id:
        return []

    missing_match_ids = list(
        {str(c["match_id"]) for c in claims_by_id.values() if str(c["match_id"]) not in match_by_id}
    )
    if missing_match_ids:
        extra_m = (
            sb.table("matches")
            .select("id,lost_item_id,found_item_id,total_score,confidence_ratio,status")
            .in_("id", missing_match_ids)
            .execute()
        )
        for m in extra_m.data or []:
            match_by_id[str(m["id"])] = m

    needed_item_ids: set[str] = set()
    for m in match_by_id.values():
        if m.get("lost_item_id"):
            needed_item_ids.add(str(m["lost_item_id"]))
        if m.get("found_item_id"):
            needed_item_ids.add(str(m["found_item_id"]))
    missing_item_ids = [iid for iid in needed_item_ids if iid not in item_by_id]
    if missing_item_ids:
        extra_items = select_items_safe(
            sb,
            in_filters=[("id", missing_item_ids)],
            limit=len(missing_item_ids) + 5,
        )
        for item_row in extra_items:
            item_by_id[str(item_row["id"])] = item_row

    user_ids: list[str] = []
    for c in claims_by_id.values():
        user_ids.append(str(c["claimer_id"]))
        m = match_by_id.get(str(c["match_id"]))
        if m:
            f_row = item_by_id.get(str(m["found_item_id"]))
            if f_row:
                user_ids.append(str(f_row["user_id"]))
    users_by_id = _batch_fetch_users(sb, user_ids)

    all_claim_ids = list(claims_by_id.keys())
    msg_res = (
        sb.table("messages")
        .select("id,claim_id,sender_id,content,created_at")
        .in_("claim_id", all_claim_ids)
        .order("created_at", desc=True)
        .execute()
    )
    msg_counts: dict[str, int] = {}
    latest_msg_by_claim: dict[str, dict[str, Any]] = {}
    for msg in msg_res.data or []:
        cid = str(msg["claim_id"])
        msg_counts[cid] = msg_counts.get(cid, 0) + 1
        if cid not in latest_msg_by_claim:
            latest_msg_by_claim[cid] = msg

    trust_by_uid: dict[str, Any] = {}
    out: list[ClaimOut] = []

    for cid, claim_row in claims_by_id.items():
        match_row = match_by_id.get(str(claim_row["match_id"]))
        lost_row = item_by_id.get(str(match_row["lost_item_id"])) if match_row else None
        found_row = item_by_id.get(str(match_row["found_item_id"])) if match_row else None

        claimer_id = str(claim_row["claimer_id"])
        finder_id = str(found_row["user_id"]) if found_row else ""
        if current_user.id not in {claimer_id, finder_id}:
            continue

        resolved_at = claim_row.get("resolved_at")
        is_resolved = resolved_at is not None
        raw_code = (claim_row.get("handover_code") or "").strip() or None
        visible_code = raw_code if (current_user.id == claimer_id or is_resolved) else None
        verification_question = (
            (found_row.get("verification_question") or "").strip() or None if found_row else None
        )

        claimer_party: ClaimPartyOut | None = None
        if claimer_id in users_by_id:
            if claimer_id not in trust_by_uid:
                trust_by_uid[claimer_id] = compute_user_trust(sb, claimer_id, persist=False)
            trust = trust_by_uid[claimer_id]
            c_user = users_by_id[claimer_id]
            claimer_party = ClaimPartyOut(
                id=claimer_id,
                full_name=str(c_user.get("full_name") or "Kullanıcı"),
                is_campus_verified=bool(c_user.get("is_campus_verified", False)),
                avatar_url=c_user.get("avatar_url"),
                trust_score=trust.trust_score,
                flag_status=trust.flag_status,
                trust_warning=build_claimer_warning(trust),
            )

        finder_party: ClaimPartyOut | None = None
        if finder_id and finder_id in users_by_id:
            f_user = users_by_id[finder_id]
            finder_party = ClaimPartyOut(
                id=finder_id,
                full_name=str(f_user.get("full_name") or "Kullanıcı"),
                is_campus_verified=bool(f_user.get("is_campus_verified", False)),
                avatar_url=f_user.get("avatar_url"),
            )

        latest_msg = latest_msg_by_claim.get(cid)
        out.append(
            ClaimOut(
                id=cid,
                match_id=str(claim_row["match_id"]),
                claimer_id=claimer_id,
                finder_id=finder_id,
                claimer=claimer_party,
                finder=finder_party,
                lost_item=row_to_item_out(lost_row) if lost_row else None,
                found_item=row_to_item_out(found_row) if found_row else None,
                verification_question=verification_question,
                verification_answer=claim_row.get("verification_answer"),
                status=claim_row.get("status") or "PENDING",
                handover_code=visible_code,
                is_resolved=is_resolved,
                resolved_at=resolved_at,
                last_message=str(latest_msg["content"]) if latest_msg else None,
                last_message_at=latest_msg.get("created_at") if latest_msg else None,
                last_message_sender_id=str(latest_msg["sender_id"]) if latest_msg else None,
                message_count=msg_counts.get(cid, 0),
                created_at=claim_row.get("created_at"),
            )
        )

    out.sort(
        key=lambda c: str(c.last_message_at or c.created_at or ""),
        reverse=True,
    )
    return out


def get_claim_detail(sb: Client, current_user: UserProfile, claim_id: str) -> ClaimOut:
    claim_row, _, _, found_row = _get_claim_with_parties(sb, claim_id)
    claimer_id = str(claim_row["claimer_id"])
    finder_id = str(found_row["user_id"]) if found_row else ""
    if current_user.id not in {claimer_id, finder_id}:
        raise HTTPException(
            status_code=403,
            detail="Bu sahiplik talebini görüntüleme yetkiniz yok.",
        )
    return hydrate_claim(sb, claim_row, current_user.id)


def review_claim(
    sb: Client,
    current_user: UserProfile,
    claim_id: str,
    decision: str,
) -> ClaimOut:
    claim_row, match_row, lost_row, found_row = _get_claim_with_parties(sb, claim_id)
    if not found_row or str(found_row["user_id"]) != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Sadece eşyayı bulan kişi talebi onaylayabilir veya reddedebilir.",
        )

    match_id = str(match_row["id"])
    claimer_id = str(claim_row["claimer_id"])

    if decision == "APPROVED":
        handover_code = f"{secrets.randbelow(900000) + 100000}"
        sb.table("claims").update(
            {"status": "APPROVED", "handover_code": handover_code}
        ).eq("id", claim_id).execute()
        sb.table("matches").update({"status": "CONFIRMED"}).eq("id", match_id).execute()
        sb.table("items").update({"status": "CLAIMED"}).eq("id", str(found_row["id"])).execute()
        if lost_row:
            sb.table("items").update({"status": "CLAIMED"}).eq("id", str(lost_row["id"])).execute()

        claim_row["status"] = "APPROVED"
        claim_row["handover_code"] = handover_code

        _send_event_notification(
            sb=sb,
            user_id=claimer_id,
            match_id=match_id,
            title="Sahiplik Talebiniz Onaylandı!",
            body=f"“{found_row['title']}” için güvenli sohbet ve teslim kodunuz oluşturuldu.",
        )
    else:
        sb.table("claims").update({"status": "REJECTED"}).eq("id", claim_id).execute()
        claim_row["status"] = "REJECTED"
        _send_event_notification(
            sb=sb,
            user_id=claimer_id,
            match_id=match_id,
            title="Sahiplik Talebi Reddedildi",
            body=f"“{found_row['title']}” ilanı için gönderdiğiniz yanıt onaylanmadı.",
        )

    compute_user_trust(sb, claimer_id, persist=True)
    return hydrate_claim(sb, claim_row, current_user.id)


def list_messages(sb: Client, current_user: UserProfile, claim_id: str) -> list[MessageOut]:
    claim_row, _, _, found_row = _get_claim_with_parties(sb, claim_id)
    claimer_id = str(claim_row["claimer_id"])
    finder_id = str(found_row["user_id"]) if found_row else ""
    if current_user.id not in {claimer_id, finder_id}:
        raise HTTPException(
            status_code=403,
            detail="Bu sohbete erişim yetkiniz yok.",
        )

    msgs_res = (
        sb.table("messages")
        .select("id,claim_id,sender_id,content,created_at")
        .eq("claim_id", claim_id)
        .order("created_at", desc=False)
        .execute()
    )
    name_cache: dict[str, str] = {}
    messages: list[MessageOut] = []
    for row in msgs_res.data or []:
        sender_id = str(row["sender_id"])
        if sender_id not in name_cache:
            name_cache[sender_id] = _fetch_user_name(sb, sender_id)
        messages.append(
            MessageOut(
                id=str(row["id"]),
                claim_id=str(row["claim_id"]),
                sender_id=sender_id,
                sender_name=name_cache[sender_id],
                content=str(row["content"]),
                created_at=row.get("created_at"),
            )
        )
    return messages


def send_message(
    sb: Client,
    current_user: UserProfile,
    claim_id: str,
    content: str,
) -> MessageOut:
    claim_row, _, _, found_row = _get_claim_with_parties(sb, claim_id)
    claimer_id = str(claim_row["claimer_id"])
    finder_id = str(found_row["user_id"]) if found_row else ""
    if current_user.id not in {claimer_id, finder_id}:
        raise HTTPException(
            status_code=403,
            detail="Bu sohbete mesaj gönderme yetkiniz yok.",
        )
    if claim_row.get("status") != "APPROVED":
        raise HTTPException(
            status_code=400,
            detail="Güvenli sohbet yalnızca onaylanmış taleplerde kullanılabilir.",
        )

    cleaned = content.strip()
    if not cleaned:
        raise HTTPException(status_code=422, detail="Mesaj boş olamaz.")

    inserted = (
        sb.table("messages")
        .insert(
            {
                "claim_id": claim_id,
                "sender_id": current_user.id,
                "content": cleaned,
            }
        )
        .execute()
    )
    row = inserted.data[0]

    recipient_id = finder_id if current_user.id == claimer_id else claimer_id
    if recipient_id and recipient_id != current_user.id:
        item_title = str(found_row.get("title") or "Eşya") if found_row else "Eşya"
        preview = cleaned[:80] + ("..." if len(cleaned) > 80 else "")
        _send_event_notification(
            sb=sb,
            user_id=recipient_id,
            match_id=str(claim_row["match_id"]),
            title=f"Yeni Mesaj: {current_user.full_name}",
            body=f"“{item_title}” sohbeti: {preview}",
        )

    return MessageOut(
        id=str(row["id"]),
        claim_id=str(row["claim_id"]),
        sender_id=str(row["sender_id"]),
        sender_name=current_user.full_name,
        content=str(row["content"]),
        created_at=row.get("created_at"),
    )


def verify_handover(
    sb: Client,
    current_user: UserProfile,
    claim_id: str,
    raw_code: str,
) -> ClaimOut:
    claim_row, match_row, lost_row, found_row = _get_claim_with_parties(sb, claim_id)
    if not found_row or str(found_row["user_id"]) != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Teslim kodunu yalnızca eşyayı bulan kişi doğrulayabilir.",
        )
    if claim_row.get("status") != "APPROVED":
        raise HTTPException(status_code=400, detail="Talep henüz onaylanmamış.")
    if claim_row.get("resolved_at") is not None:
        raise HTTPException(status_code=400, detail="Bu teslim zaten tamamlanmış.")

    failed_so_far = _HANDOVER_FAILED_ATTEMPTS.get(claim_id, 0)
    if failed_so_far >= MAX_HANDOVER_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Çok fazla hatalı teslim kodu denemesi yapıldı. Güvenlik nedeniyle teslim kodu doğrulaması kilitlendi.",
        )

    expected = (claim_row.get("handover_code") or "").strip()
    extracted = raw_code.strip().split(":")[-1].strip()
    if not expected or extracted != expected:
        failed_so_far += 1
        _HANDOVER_FAILED_ATTEMPTS[claim_id] = failed_so_far
        remaining = MAX_HANDOVER_ATTEMPTS - failed_so_far
        if remaining <= 0:
            raise HTTPException(
                status_code=429,
                detail="Çok fazla hatalı teslim kodu denemesi yapıldı. Güvenlik nedeniyle teslim kodu doğrulaması kilitlendi.",
            )
        raise HTTPException(
            status_code=400,
            detail=f"Teslim kodu hatalı. Kalan deneme hakkı: {remaining}",
        )

    _HANDOVER_FAILED_ATTEMPTS.pop(claim_id, None)

    now_iso = datetime.now(timezone.utc).isoformat()
    sb.table("claims").update({"resolved_at": now_iso}).eq("id", claim_id).execute()
    sb.table("matches").update({"status": "CONFIRMED"}).eq("id", str(match_row["id"])).execute()

    if found_row:
        sb.table("items").update({"status": "RESOLVED"}).eq("id", str(found_row["id"])).execute()
    if lost_row:
        sb.table("items").update({"status": "RESOLVED"}).eq("id", str(lost_row["id"])).execute()

    claim_row["resolved_at"] = now_iso
    claimer_id = str(claim_row["claimer_id"])
    compute_user_trust(sb, claimer_id, persist=True)
    _send_event_notification(
        sb=sb,
        user_id=claimer_id,
        match_id=str(match_row["id"]),
        title="Teslim Tamamlandı!",
        body=f"“{found_row['title']}” teslimi doğrulandı ve her iki ilan çözüldü olarak kapatıldı.",
    )
    return hydrate_claim(sb, claim_row, current_user.id)


def cancel_claim(
    sb: Client,
    current_user: UserProfile,
    claim_id: str,
) -> ClaimOut:
    """Allow either claimer or finder to cancel an unresolved claim and restore items back to ACTIVE."""
    claim_row, match_row, lost_row, found_row = _get_claim_with_parties(sb, claim_id)
    claimer_id = str(claim_row["claimer_id"])
    finder_id = str(found_row["user_id"]) if found_row else ""

    if current_user.id not in {claimer_id, finder_id}:
        raise HTTPException(
            status_code=403,
            detail="Bu talebi iptal etme yetkiniz yok.",
        )
    if claim_row.get("resolved_at") is not None:
        raise HTTPException(
            status_code=400,
            detail="Tamamlanmış teslim iptal edilemez.",
        )
    if claim_row.get("status") == "REJECTED":
        raise HTTPException(
            status_code=400,
            detail="Bu talep zaten kapatılmış.",
        )

    was_approved = claim_row.get("status") == "APPROVED"
    sb.table("claims").update({"status": "REJECTED", "handover_code": None}).eq("id", claim_id).execute()
    claim_row["status"] = "REJECTED"
    claim_row["handover_code"] = None
    _HANDOVER_FAILED_ATTEMPTS.pop(claim_id, None)

    if was_approved:
        _restore_claim_items_to_active(sb, match_row, lost_row, found_row)

    counterpart_id = finder_id if current_user.id == claimer_id else claimer_id
    if counterpart_id and found_row:
        _send_event_notification(
            sb=sb,
            user_id=counterpart_id,
            match_id=str(match_row["id"]),
            title="Teslim Süreci İptal Edildi",
            body=f"“{found_row['title']}” için açılan talep iptal edildi ve ilan tekrar Keşfet akışına döndürüldü.",
        )

    return hydrate_claim(sb, claim_row, current_user.id)
