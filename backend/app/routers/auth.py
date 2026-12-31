"""Kimlik dogrulama, kurumsal OTP rozet dogrulama, profil resmi ve guvenilirlik skoru."""

import base64
import secrets
import time
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError
from supabase import Client

from app.core.config import get_settings
from app.core.deps import get_current_user, is_campus_email, require_supabase, sync_public_user
from app.schemas import (
    Base64PhotoUploadRequest,
    CampusOtpRequest,
    CampusOtpRequestOut,
    CampusOtpVerifyRequest,
    RegisterRequest,
    UserProfile,
    UserTrustOut,
)
from app.services.trust_service import compute_user_trust

router = APIRouter(prefix="/api/v1/auth", tags=["Kimlik Doğrulama"])
AVATAR_BUCKET = "item-photos"
MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB ham giris -> ~20 KB 320x320 JPEG cikis
OTP_TTL_SECONDS = 600
MAX_OTP_ATTEMPTS = 5
_CAMPUS_OTP_STORE: dict[str, dict] = {}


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
    sb: Client = Depends(require_supabase),
) -> UserProfile:
    trust = compute_user_trust(sb, current_user.id, persist=False)
    return current_user.model_copy(
        update={
            "trust_score": trust.trust_score,
            "flag_status": trust.flag_status,
        }
    )


@router.get("/trust", response_model=UserTrustOut)
def read_my_trust(
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> UserTrustOut:
    return compute_user_trust(sb, current_user.id, persist=False)


def _resize_avatar_bytes(raw_bytes: bytes, mime_hint: str | None) -> tuple[bytes, str, str]:
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode != "RGB":
                img = img.convert("RGB")
            square = ImageOps.fit(img, (320, 320), method=Image.Resampling.LANCZOS)
            out = BytesIO()
            square.save(out, format="JPEG", quality=82, optimize=True)
            return out.getvalue(), "image/jpeg", "jpg"
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        clean_mime = (mime_hint or "").strip().lower()
        is_heif_brand = len(raw_bytes) > 12 and raw_bytes[4:8] == b"ftyp"
        if clean_mime in {"image/heic", "image/heif", "image/avif"} or is_heif_brand:
            return raw_bytes, (clean_mime or "image/heic"), "heic"
        raise HTTPException(status_code=400, detail="Geçersiz profil fotoğrafı.") from exc


def _persist_user_avatar(sb: Client, current_user: UserProfile, avatar_url: str | None) -> None:
    try:
        sb.auth.admin.update_user_by_id(
            current_user.id,
            {
                "user_metadata": {
                    "full_name": current_user.full_name,
                    "avatar_url": avatar_url,
                }
            },
        )
    except Exception:
        pass

    try:
        sb.table("users").update({"avatar_url": avatar_url}).eq("id", current_user.id).execute()
    except Exception:
        pass


@router.post("/avatar", response_model=UserProfile)
def upload_profile_avatar(
    payload: Base64PhotoUploadRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> UserProfile:
    encoded = payload.base64_data.strip()
    if "," in encoded and encoded.lower().startswith("data:"):
        encoded = encoded.split(",", 1)[1]
    try:
        raw_bytes = base64.b64decode(encoded, validate=False)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Geçersiz Base64 görsel verisi.") from exc

    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Boş fotoğraf verisi gönderildi.")
    if len(raw_bytes) > MAX_AVATAR_BYTES:
        raise HTTPException(status_code=413, detail="Profil fotoğrafı en fazla 5 MB olabilir.")

    processed_bytes, content_type, ext = _resize_avatar_bytes(raw_bytes, payload.mime_type)
    try:
        sb.storage.get_bucket(AVATAR_BUCKET)
    except Exception:
        try:
            sb.storage.create_bucket(AVATAR_BUCKET, options={"public": True})
        except Exception:
            pass

    storage_path = f"avatars/{current_user.id}.{ext}"
    try:
        sb.storage.from_(AVATAR_BUCKET).upload(
            path=storage_path,
            file=processed_bytes,
            file_options={"content-type": content_type, "upsert": "true"},
        )
        base_url = sb.storage.from_(AVATAR_BUCKET).get_public_url(storage_path).rstrip("?")
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Profil fotoğrafı yüklenemedi: {exc}",
        ) from exc

    versioned_url = f"{base_url}?v={int(time.time())}"
    _persist_user_avatar(sb, current_user, versioned_url)
    trust = compute_user_trust(sb, current_user.id, persist=False)
    return current_user.model_copy(
        update={
            "avatar_url": versioned_url,
            "trust_score": trust.trust_score,
            "flag_status": trust.flag_status,
        }
    )


@router.delete("/avatar", response_model=UserProfile)
def delete_profile_avatar(
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> UserProfile:
    try:
        sb.storage.from_(AVATAR_BUCKET).remove(
            [f"avatars/{current_user.id}.jpg", f"avatars/{current_user.id}.heic"]
        )
    except Exception:
        pass

    _persist_user_avatar(sb, current_user, None)
    trust = compute_user_trust(sb, current_user.id, persist=False)
    return current_user.model_copy(
        update={
            "avatar_url": None,
            "trust_score": trust.trust_score,
            "flag_status": trust.flag_status,
        }
    )


@router.post("/request-campus-otp", response_model=CampusOtpRequestOut)
def request_campus_otp(
    payload: CampusOtpRequest | None = None,
    current_user: UserProfile = Depends(get_current_user),
) -> CampusOtpRequestOut:
    target_email = (
        str(payload.email).strip().lower()
        if payload and payload.email
        else current_user.email.strip().lower()
    )
    if not is_campus_email(target_email):
        raise HTTPException(
            status_code=400,
            detail="Yalnızca @kastamonu.edu.tr ve @ogr.kastamonu.edu.tr adresleri doğrulanabilir.",
        )

    code = f"{secrets.randbelow(900000) + 100000}"
    _CAMPUS_OTP_STORE[current_user.id] = {
        "code": code,
        "email": target_email,
        "expires_at": time.time() + OTP_TTL_SECONDS,
        "attempts": 0,
    }
    settings = get_settings()
    expose_demo = settings.app_env.lower() != "production"

    return CampusOtpRequestOut(
        sent=True,
        target_email=target_email,
        expires_in_seconds=OTP_TTL_SECONDS,
        demo_otp_code=code if expose_demo else None,
        message=f"{target_email} adresi için 6 haneli kurumsal doğrulama kodu oluşturuldu.",
    )


@router.post("/verify-campus-otp", response_model=UserProfile)
def verify_campus_otp(
    payload: CampusOtpVerifyRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> UserProfile:
    entry = _CAMPUS_OTP_STORE.get(current_user.id)
    if not entry:
        raise HTTPException(
            status_code=400,
            detail="Aktif doğrulama kodu bulunamadı. Lütfen önce kod talep edin.",
        )
    if time.time() > float(entry["expires_at"]):
        _CAMPUS_OTP_STORE.pop(current_user.id, None)
        raise HTTPException(
            status_code=400,
            detail="Doğrulama kodunun süresi dolmuş. Lütfen yeni kod talep edin.",
        )
    if int(entry["attempts"]) >= MAX_OTP_ATTEMPTS:
        _CAMPUS_OTP_STORE.pop(current_user.id, None)
        raise HTTPException(
            status_code=429,
            detail="Çok fazla hatalı deneme yapıldı. Lütfen yeni doğrulama kodu isteyin.",
        )

    if payload.code.strip() != str(entry["code"]):
        entry["attempts"] = int(entry["attempts"]) + 1
        remaining = MAX_OTP_ATTEMPTS - int(entry["attempts"])
        if remaining <= 0:
            _CAMPUS_OTP_STORE.pop(current_user.id, None)
            raise HTTPException(
                status_code=429,
                detail="Çok fazla hatalı deneme yapıldı. Lütfen yeni doğrulama kodu isteyin.",
            )
        raise HTTPException(
            status_code=400,
            detail=f"Doğrulama kodu hatalı. Kalan deneme hakkı: {remaining}",
        )

    _CAMPUS_OTP_STORE.pop(current_user.id, None)
    sb.table("users").update({"is_campus_verified": True}).eq("id", current_user.id).execute()
    trust = compute_user_trust(sb, current_user.id, persist=False)
    return current_user.model_copy(
        update={
            "is_campus_verified": True,
            "trust_score": trust.trust_score,
            "flag_status": trust.flag_status,
        }
    )
