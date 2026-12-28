"""FastAPI bagimliliklari: Supabase istemcisi ve JWT kullanici dogrulamasi."""

from fastapi import Depends, Header, HTTPException
from supabase import Client

from app.core.db import get_supabase_client
from app.schemas import UserProfile


def is_campus_email(email: str) -> bool:
    """Return True only for Kastamonu University email addresses (@kastamonu.edu.tr / @ogr.kastamonu.edu.tr)."""
    cleaned = email.strip().lower()
    return cleaned.endswith("@kastamonu.edu.tr") or cleaned.endswith(".kastamonu.edu.tr")


def require_supabase() -> Client:
    """Return configured Supabase client or raise 503."""
    client = get_supabase_client()
    if client is None:
        raise HTTPException(
            status_code=503,
            detail="Supabase bağlantısı yapılandırılmamış.",
        )
    return client


def sync_public_user(
    sb: Client,
    user_id: str,
    email: str,
    full_name: str | None = None,
) -> UserProfile:
    """Ensure a matching row exists in public.users and return its UserProfile."""
    normalized_email = email.strip().lower()
    display_name = (full_name or normalized_email.split("@")[0]).strip()

    existing_by_id = (
        sb.table("users")
        .select("id,full_name,email,is_campus_verified,created_at")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    if existing_by_id.data:
        return UserProfile.model_validate(existing_by_id.data[0])

    existing_by_email = (
        sb.table("users")
        .select("id,full_name,email,is_campus_verified,created_at")
        .eq("email", normalized_email)
        .limit(1)
        .execute()
    )
    if existing_by_email.data:
        return UserProfile.model_validate(existing_by_email.data[0])

    payload = {
        "id": user_id,
        "full_name": display_name,
        "email": normalized_email,
        "is_campus_verified": is_campus_email(normalized_email),
    }
    inserted = sb.table("users").upsert(payload, on_conflict="email").execute()
    if inserted.data:
        return UserProfile.model_validate(inserted.data[0])
    return UserProfile(**payload)


def _extract_bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def get_current_user(
    authorization: str | None = Header(default=None),
    sb: Client = Depends(require_supabase),
) -> UserProfile:
    """Validate Supabase JWT Bearer token and return synced UserProfile."""
    token = _extract_bearer_token(authorization)
    if not token:
        raise HTTPException(
            status_code=401,
            detail="Oturum doğrulaması gerekli. Lütfen giriş yapın.",
        )

    try:
        user_response = sb.auth.get_user(token)
    except Exception as exc:
        raise HTTPException(
            status_code=401,
            detail="Geçersiz veya süresi dolmuş oturum anahtarı.",
        ) from exc

    auth_user = getattr(user_response, "user", None)
    if auth_user is None or not getattr(auth_user, "id", None) or not getattr(auth_user, "email", None):
        raise HTTPException(
            status_code=401,
            detail="Kullanıcı oturumu doğrulanamadı.",
        )

    metadata = getattr(auth_user, "user_metadata", None) or {}
    full_name = metadata.get("full_name") if isinstance(metadata, dict) else None
    return sync_public_user(
        sb=sb,
        user_id=str(auth_user.id),
        email=str(auth_user.email),
        full_name=full_name,
    )


def get_optional_user(
    authorization: str | None = Header(default=None),
    sb: Client = Depends(require_supabase),
) -> UserProfile | None:
    """Return UserProfile when a Bearer header is present, otherwise None."""
    if not authorization:
        return None
    return get_current_user(authorization=authorization, sb=sb)
