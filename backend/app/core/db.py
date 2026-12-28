"""Supabase istemci baglantisi (backend yalnizca service_role kullanir)."""

import re
from functools import lru_cache

from supabase import Client, create_client

from app.core.config import get_settings

_SUPABASE_PATH_SUFFIX_RE = re.compile(
    r"/(rest|auth|storage|realtime)/v1/?$", flags=re.IGNORECASE
)


def normalize_supabase_url(raw_url: str) -> str:
    """Strip trailing slashes and accidental /rest/v1, /auth/v1, /storage/v1 suffixes."""
    cleaned = raw_url.strip().rstrip("/")
    cleaned = _SUPABASE_PATH_SUFFIX_RE.sub("", cleaned)
    return cleaned.rstrip("/")


def _looks_like_placeholder(value: str) -> bool:
    cleaned = value.strip()
    return (
        not cleaned
        or "YOUR_PROJECT_ID" in cleaned
        or "YOUR_SUPABASE_SERVICE_ROLE_KEY" in cleaned
        or "YOUR_" in cleaned
    )


def is_supabase_configured() -> bool:
    """Return True when real Supabase URL and service_role key are configured."""
    settings = get_settings()
    return not _looks_like_placeholder(settings.supabase_url) and not _looks_like_placeholder(
        settings.supabase_service_role_key
    )


@lru_cache
def get_supabase_client() -> Client | None:
    """Return cached Supabase service client, or None if .env is not configured yet."""
    if not is_supabase_configured():
        return None
    settings = get_settings()
    return create_client(
        normalize_supabase_url(settings.supabase_url),
        settings.supabase_service_role_key.strip(),
    )
