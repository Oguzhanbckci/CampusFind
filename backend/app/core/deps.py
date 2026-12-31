"""FastAPI bagimliliklari: Supabase istemcisi ve JWT kullanici dogrulamasi."""

from fastapi import Depends, Header, HTTPException
from supabase import Client

from app.core.config import get_settings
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


def _select_user_row(sb: Client, col: str, val: str) -> dict | None:
    for cols in (
        "id,full_name,email,is_campus_verified,avatar_url,created_at",
        "id,full_name,email,is_campus_verified,created_at",
    ):
        try:
            res = sb.table("users").select(cols).eq(col, val).limit(1).execute()
            if res.data:
                return dict(res.data[0])
            return None
        except Exception as exc:
            if cols.startswith("id,full_name,email,is_campus_verified,avatar_url") and "avatar_url" in str(exc).lower():
                continue
            raise
    return None


def sync_public_user(
    sb: Client,
    user_id: str,
    email: str,
    full_name: str | None = None,
    avatar_url: str | None = None,
) -> UserProfile:
    """Ensure a matching row exists in public.users and return its UserProfile."""
    normalized_email = email.strip().lower()
    display_name = (full_name or normalized_email.split("@")[0]).strip()

    existing_by_id = _select_user_row(sb, "id", user_id)
    if existing_by_id:
        if not existing_by_id.get("avatar_url") and avatar_url:
            existing_by_id["avatar_url"] = avatar_url
        return UserProfile.model_validate(existing_by_id)

    existing_by_email = _select_user_row(sb, "email", normalized_email)
    if existing_by_email:
        if not existing_by_email.get("avatar_url") and avatar_url:
            existing_by_email["avatar_url"] = avatar_url
        return UserProfile.model_validate(existing_by_email)

    auto_verify = (
        False if get_settings().require_campus_otp else is_campus_email(normalized_email)
    )
    payload = {
        "id": user_id,
        "full_name": display_name,
        "email": normalized_email,
        "is_campus_verified": auto_verify,
    }
    inserted = sb.table("users").upsert(payload, on_conflict="email").execute()
    if inserted.data:
        row = dict(inserted.data[0])
        if not row.get("avatar_url") and avatar_url:
            row["avatar_url"] = avatar_url
        return UserProfile.model_validate(row)
    return UserProfile(**payload, avatar_url=avatar_url)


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
    raw_avatar = metadata.get("avatar_url") if isinstance(metadata, dict) else None
    avatar_url = str(raw_avatar).strip() if isinstance(raw_avatar, str) and raw_avatar.strip() else None
    return sync_public_user(
        sb=sb,
        user_id=str(auth_user.id),
        email=str(auth_user.email),
        full_name=full_name,
        avatar_url=avatar_url,
    )


def get_optional_user(
    authorization: str | None = Header(default=None),
    sb: Client = Depends(require_supabase),
) -> UserProfile | None:
    """Return UserProfile when a Bearer header is present, otherwise None."""
    if not authorization:
        return None
    return get_current_user(authorization=authorization, sb=sb)
