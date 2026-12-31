"""Sahiplik dogrulama talepleri, guvenli sohbet ve QR/kod teslim uc noktalari."""

from fastapi import APIRouter, Depends
from supabase import Client

from app.core.deps import get_current_user, require_supabase
from app.schemas import (
    ClaimCreateRequest,
    ClaimOut,
    ClaimReviewRequest,
    HandoverVerifyRequest,
    MessageCreateRequest,
    MessageOut,
    UserProfile,
)
from app.services.claim_service import (
    cancel_claim,
    create_claim,
    get_claim_detail,
    list_claims_for_user,
    list_messages,
    review_claim,
    send_message,
    verify_handover,
)

router = APIRouter(prefix="/api/v1/claims", tags=["Doğrulama & Teslim"])


@router.post("", status_code=201, response_model=ClaimOut)
def create_claim_endpoint(
    payload: ClaimCreateRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ClaimOut:
    return create_claim(sb, current_user, payload)


@router.get("", response_model=list[ClaimOut])
def list_my_claims_endpoint(
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> list[ClaimOut]:
    return list_claims_for_user(sb, current_user)


@router.get("/{claim_id}", response_model=ClaimOut)
def get_claim_detail_endpoint(
    claim_id: str,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ClaimOut:
    return get_claim_detail(sb, current_user, claim_id)


@router.patch("/{claim_id}/review", response_model=ClaimOut)
def review_claim_endpoint(
    claim_id: str,
    payload: ClaimReviewRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ClaimOut:
    return review_claim(sb, current_user, claim_id, payload.decision)


@router.get("/{claim_id}/messages", response_model=list[MessageOut])
def list_claim_messages_endpoint(
    claim_id: str,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> list[MessageOut]:
    return list_messages(sb, current_user, claim_id)


@router.post("/{claim_id}/messages", status_code=201, response_model=MessageOut)
def send_claim_message_endpoint(
    claim_id: str,
    payload: MessageCreateRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> MessageOut:
    return send_message(sb, current_user, claim_id, payload.content)


@router.post("/{claim_id}/handover", response_model=ClaimOut)
def verify_handover_endpoint(
    claim_id: str,
    payload: HandoverVerifyRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ClaimOut:
    return verify_handover(sb, current_user, claim_id, payload.code)


@router.post("/{claim_id}/cancel", response_model=ClaimOut)
def cancel_claim_endpoint(
    claim_id: str,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ClaimOut:
    return cancel_claim(sb, current_user, claim_id)
