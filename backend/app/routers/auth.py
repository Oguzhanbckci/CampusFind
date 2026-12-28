"""Kimlik dogrulama uc noktalari (kayit + profil)."""

from fastapi import APIRouter, Depends, HTTPException
from supabase import Client

from app.core.deps import get_current_user, require_supabase, sync_public_user
from app.schemas import RegisterRequest, UserProfile

router = APIRouter(prefix="/api/v1/auth", tags=["Kimlik Doğrulama"])


@router.post("/register", status_code=201, response_model=UserProfile)
def register_user(
    payload: RegisterRequest,
    sb: Client = Depends(require_supabase),
) -> UserProfile:
    normalized_email = payload.email.strip().lower()
    full_name = payload.full_name.strip()

    try:
        created = sb.auth.admin.create_user(
            {
                "email": normalized_email,
                "password": payload.password,
                "email_confirm": True,
                "user_metadata": {"full_name": full_name},
            }
        )
    except Exception as exc:
        message = str(exc).lower()
        if "already" in message or "registered" in message or "exists" in message or "duplicate" in message:
            raise HTTPException(
                status_code=409,
                detail="Bu e-posta adresi zaten kayıtlı.",
            ) from exc
        raise HTTPException(
            status_code=400,
            detail="Kayıt işlemi sırasında bir hata oluştu.",
        ) from exc

    auth_user = getattr(created, "user", None)
    if auth_user is None or not getattr(auth_user, "id", None):
        raise HTTPException(
            status_code=500,
            detail="Kullanıcı hesabı oluşturulamadı.",
        )

    return sync_public_user(
        sb=sb,
        user_id=str(auth_user.id),
        email=normalized_email,
        full_name=full_name,
    )


@router.get("/me", response_model=UserProfile)
def read_current_user(
    current_user: UserProfile = Depends(get_current_user),
) -> UserProfile:
    return current_user
