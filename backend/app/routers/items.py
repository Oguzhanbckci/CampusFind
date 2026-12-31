"""Ilan olusturma, listeleme, detay, duzenleme, silme, durum guncelleme ve fotograf yukleme."""

import base64
import logging
from io import BytesIO
from typing import Any, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from supabase import Client

from app.core.deps import get_current_user, get_optional_user, require_supabase
from app.core.taxonomy import CATEGORY_TAXONOMY, COLORS, normalize_code, normalize_turkish
from app.matching.v2_visual import try_encode_image_bytes
from app.schemas import (
    Base64PhotoUploadRequest,
    ItemCreateRequest,
    ItemDeleteOut,
    ItemMatchOut,
    ItemOut,
    ItemStatusUpdateRequest,
    ItemUpdateRequest,
    PhotoUploadResponse,
    UserProfile,
)
from app.services.matching_service import (
    _is_missing_custody_column_error,
    archive_expired_active_items,
    encode_legacy_custody_description,
    list_matches_for_item,
    row_to_item_out,
    run_matching_for_item,
    select_items_safe,
)

logger = logging.getLogger("campusfind.items")
router = APIRouter(prefix="/api/v1/items", tags=["İlanlar"])

STORAGE_BUCKET = "item-photos"
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
_MAX_CACHED_EMBEDDINGS = 128
_RECENT_PHOTO_EMBEDDINGS: dict[str, list[float]] = {}


def _cache_photo_embedding(photo_url: str, embedding: list[float]) -> None:
    if len(_RECENT_PHOTO_EMBEDDINGS) >= _MAX_CACHED_EMBEDDINGS:
        oldest_key = next(iter(_RECENT_PHOTO_EMBEDDINGS))
        _RECENT_PHOTO_EMBEDDINGS.pop(oldest_key, None)
    _RECENT_PHOTO_EMBEDDINGS[photo_url] = embedding


def _ensure_bucket_exists(sb: Client) -> None:
    try:
        sb.storage.get_bucket(STORAGE_BUCKET)
    except Exception as exc:
        logger.debug("Bucket check failed (%s): %s", STORAGE_BUCKET, exc)
        try:
            sb.storage.create_bucket(STORAGE_BUCKET, options={"public": True})
        except Exception as create_exc:
            logger.warning("Bucket create skipped (%s): %s", STORAGE_BUCKET, create_exc)


def _process_image_to_jpeg(raw_bytes: bytes, mime_hint: str | None = None) -> tuple[bytes, str, str]:
    """Normalize uploaded image to compressed JPEG; safely pass through HEIC/HEIF/AVIF if Pillow lacks codec."""
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode != "RGB":
                img = img.convert("RGB")
            img.thumbnail((1280, 1280))
            out = BytesIO()
            img.save(out, format="JPEG", quality=82, optimize=True)
            return out.getvalue(), "image/jpeg", "jpg"
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        clean_mime = (mime_hint or "").strip().lower()
        # iPhone HEIC/HEIF gorseli ham gelirse 400 atmak yerine dogrudan sakla
        is_heif_brand = len(raw_bytes) > 12 and raw_bytes[4:8] == b"ftyp"
        if clean_mime in {"image/heic", "image/heif", "image/avif"} or is_heif_brand:
            return raw_bytes, (clean_mime or "image/heic"), "heic"
        raise HTTPException(
            status_code=400,
            detail="Geçersiz görsel dosyası.",
        ) from exc


def _store_photo_bytes(
    *,
    raw_bytes: bytes,
    mime_hint: str | None,
    current_user: UserProfile,
    sb: Client,
) -> PhotoUploadResponse:
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Boş dosya yüklendi.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Fotoğraf boyutu en fazla 10 MB olabilir.",
        )

    processed_bytes, content_type, ext = _process_image_to_jpeg(raw_bytes, mime_hint)
    _ensure_bucket_exists(sb)

    storage_path = f"{current_user.id}/{uuid4().hex}.{ext}"
    try:
        sb.storage.from_(STORAGE_BUCKET).upload(
            path=storage_path,
            file=processed_bytes,
            file_options={"content-type": content_type, "upsert": "true"},
        )
        public_url = sb.storage.from_(STORAGE_BUCKET).get_public_url(storage_path).rstrip("?")
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Fotoğraf depolama alanına yüklenemedi: {exc}",
        ) from exc

    embedding = try_encode_image_bytes(processed_bytes) if ext == "jpg" else None
    if embedding is not None:
        _cache_photo_embedding(public_url, embedding)

    return PhotoUploadResponse(
        photo_url=public_url,
        storage_path=storage_path,
        embedding_ready=embedding is not None,
    )


def _validate_category_and_color(
    main_category: str,
    sub_category: str | None,
    color: str | None,
) -> tuple[str, str | None, str | None]:
    main_cat = normalize_code(main_category)
    if main_cat not in CATEGORY_TAXONOMY:
        raise HTTPException(status_code=422, detail="Geçersiz ana kategori.")

    sub_cat: str | None = None
    if sub_category:
        normalized_sub = normalize_code(sub_category)
        allowed_subs = CATEGORY_TAXONOMY[main_cat]["subcategories"]
        if normalized_sub not in allowed_subs:
            raise HTTPException(status_code=422, detail="Geçersiz alt kategori.")
        sub_cat = normalized_sub

    color_code: str | None = None
    if color:
        normalized_color = normalize_code(color)
        if normalized_color not in COLORS:
            raise HTTPException(status_code=422, detail="Geçersiz renk seçimi.")
        color_code = normalized_color

    return main_cat, sub_cat, color_code


@router.post("/upload-photo", response_model=PhotoUploadResponse)
async def upload_item_photo(
    file: UploadFile = File(...),
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> PhotoUploadResponse:
    raw_bytes = await file.read()
    return _store_photo_bytes(
        raw_bytes=raw_bytes,
        mime_hint=file.content_type,
        current_user=current_user,
        sb=sb,
    )


@router.post("/upload-photo-base64", response_model=PhotoUploadResponse)
def upload_item_photo_base64(
    payload: Base64PhotoUploadRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> PhotoUploadResponse:
    encoded = payload.base64_data.strip()
    if "," in encoded and encoded.lower().startswith("data:"):
        encoded = encoded.split(",", 1)[1]
    try:
        raw_bytes = base64.b64decode(encoded, validate=False)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Geçersiz Base64 görsel verisi.") from exc

    return _store_photo_bytes(
        raw_bytes=raw_bytes,
        mime_hint=payload.mime_type,
        current_user=current_user,
        sb=sb,
    )


@router.post("", status_code=201, response_model=ItemOut)
def create_item(
    payload: ItemCreateRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ItemOut:
    main_cat, sub_cat, color_code = _validate_category_and_color(
        payload.main_category,
        payload.sub_category,
        payload.color,
    )

    verification_question: str | None = None
    custody_type = "WITH_FINDER"
    custody_note: str | None = None
    if payload.type == "FOUND":
        if payload.verification_question:
            verification_question = payload.verification_question.strip() or None
        custody_type = payload.custody_type
        custody_note = (payload.custody_note or "").strip() or None

    base_data: dict[str, Any] = {
        "user_id": current_user.id,
        "type": payload.type,
        "status": "ACTIVE",
        "title": payload.title.strip(),
        "description": (payload.description or "").strip() or None,
        "main_category": main_cat,
        "sub_category": sub_cat,
        "color": color_code,
        "brand": (payload.brand or "").strip() or None,
        "location_id": payload.location_id,
        "event_date": payload.event_date.isoformat(),
        "photo_url": (payload.photo_url or "").strip() or None,
        "verification_question": verification_question,
    }

    insert_data = {
        **base_data,
        "custody_type": custody_type,
        "custody_note": custody_note,
    }
    photo_url_val = base_data.get("photo_url")
    if photo_url_val and photo_url_val in _RECENT_PHOTO_EMBEDDINGS:
        insert_data["image_embedding"] = _RECENT_PHOTO_EMBEDDINGS[photo_url_val]

    try:
        inserted = sb.table("items").insert(insert_data).execute()
    except Exception as exc:
        if "image_embedding" in insert_data and "image_embedding" in str(exc).lower():
            insert_data.pop("image_embedding", None)
            try:
                inserted = sb.table("items").insert(insert_data).execute()
            except Exception as inner_exc:
                if not _is_missing_custody_column_error(inner_exc):
                    raise
                legacy_data = {
                    **base_data,
                    "description": encode_legacy_custody_description(
                        base_data["description"],
                        custody_type,
                        custody_note,
                    ),
                }
                inserted = sb.table("items").insert(legacy_data).execute()
        elif not _is_missing_custody_column_error(exc):
            raise
        else:
            legacy_data = {
                **base_data,
                "description": encode_legacy_custody_description(
                    base_data["description"],
                    custody_type,
                    custody_note,
                ),
            }
            inserted = sb.table("items").insert(legacy_data).execute()

    if not inserted.data:
        raise HTTPException(status_code=500, detail="İlan kaydedilemedi.")

    created_id = str(inserted.data[0]["id"])
    run_matching_for_item(sb, created_id)

    fetched = select_items_safe(sb, [("id", created_id)], limit=1)
    if fetched:
        return row_to_item_out(fetched[0])
    return row_to_item_out(inserted.data[0])


@router.get("", response_model=list[ItemOut])
def list_items(
    type: Literal["LOST", "FOUND"] | None = Query(default=None),
    main_category: str | None = Query(default=None),
    location_id: int | None = Query(default=None),
    status: Literal["ACTIVE", "CLAIMED", "RESOLVED", "ALL"] = Query(default="ACTIVE"),
    q: str | None = Query(default=None),
    mine: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=5000),
    current_user: UserProfile | None = Depends(get_optional_user),
    sb: Client = Depends(require_supabase),
) -> list[ItemOut]:
    if mine and current_user is None:
        raise HTTPException(
            status_code=401,
            detail="Kendi ilanlarınızı görmek için giriş yapmalısınız.",
        )

    try:
        archive_expired_active_items(sb)
    except Exception as exc:
        logger.warning("Expiry sweep failed: %s", exc)

    filters: list[tuple[str, Any]] = []
    if mine and current_user is not None:
        filters.append(("user_id", current_user.id))
    if type is not None:
        filters.append(("type", type))
    if main_category:
        filters.append(("main_category", normalize_code(main_category)))
    if location_id is not None:
        filters.append(("location_id", location_id))
    if status != "ALL":
        filters.append(("status", status))

    has_query = bool(q and q.strip())
    if has_query:
        search_limit = min(max((offset + limit) * 3, 120), 300)
        rows = select_items_safe(
            sb,
            filters,
            order_col="created_at",
            order_desc=True,
            limit=search_limit,
        )
        rows = [
            r for r in rows if not str(r.get("title") or "").startswith("Sahiplik Talebi: ")
        ]
        needle = normalize_turkish(q or "")
        filtered: list[dict[str, Any]] = []
        for row in rows:
            haystack = normalize_turkish(
                " ".join(
                    [
                        str(row.get("title") or ""),
                        str(row.get("description") or ""),
                        str(row.get("brand") or ""),
                    ]
                )
            )
            if needle in haystack:
                filtered.append(row)
                if len(filtered) >= offset + limit:
                    break
        rows = filtered[offset : offset + limit]
    elif not mine and status == "ACTIVE":
        rows = select_items_safe(
            sb,
            filters,
            order_col="created_at",
            order_desc=True,
            limit=limit,
            offset=offset,
        )
        rows = [
            r for r in rows if not str(r.get("title") or "").startswith("Sahiplik Talebi: ")
        ]
    else:
        rows = select_items_safe(
            sb,
            filters,
            order_col="created_at",
            order_desc=True,
            limit=offset + limit + 20,
        )
        rows = [
            r for r in rows if not str(r.get("title") or "").startswith("Sahiplik Talebi: ")
        ]
        rows = rows[offset : offset + limit]

    return [row_to_item_out(row) for row in rows[:limit]]


@router.get("/{item_id}", response_model=ItemOut)
def get_item_detail(
    item_id: str,
    sb: Client = Depends(require_supabase),
) -> ItemOut:
    rows = select_items_safe(sb, [("id", item_id)], limit=1)
    if not rows:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")
    return row_to_item_out(rows[0])


@router.get("/{item_id}/matches", response_model=list[ItemMatchOut])
def get_item_matches(
    item_id: str,
    sb: Client = Depends(require_supabase),
) -> list[ItemMatchOut]:
    return list_matches_for_item(sb, item_id)


@router.post("/{item_id}/rematch", response_model=list[ItemMatchOut])
def rematch_item(
    item_id: str,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> list[ItemMatchOut]:
    del current_user
    run_matching_for_item(sb, item_id)
    return list_matches_for_item(sb, item_id)


@router.patch("/{item_id}", response_model=ItemOut)
def update_item(
    item_id: str,
    payload: ItemUpdateRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ItemOut:
    existing_rows = select_items_safe(sb, [("id", item_id)], limit=1)
    if not existing_rows:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")
    existing_row = existing_rows[0]
    if str(existing_row["user_id"]) != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Sadece kendi ilanınızı düzenleyebilirsiniz.",
        )

    fields_set = payload.model_fields_set
    update_data: dict[str, Any] = {}

    if "title" in fields_set and payload.title is not None:
        update_data["title"] = payload.title.strip()
    if "description" in fields_set:
        update_data["description"] = (payload.description or "").strip() or None
    if "brand" in fields_set:
        update_data["brand"] = (payload.brand or "").strip() or None
    if "location_id" in fields_set:
        update_data["location_id"] = payload.location_id
    if "event_date" in fields_set and payload.event_date is not None:
        update_data["event_date"] = payload.event_date.isoformat()
    if "photo_url" in fields_set:
        new_photo_url = (payload.photo_url or "").strip() or None
        update_data["photo_url"] = new_photo_url
        if new_photo_url and new_photo_url in _RECENT_PHOTO_EMBEDDINGS:
            update_data["image_embedding"] = _RECENT_PHOTO_EMBEDDINGS[new_photo_url]

    if {"main_category", "sub_category", "color"} & fields_set:
        eff_main = payload.main_category if "main_category" in fields_set and payload.main_category else str(existing_row["main_category"])
        eff_sub = payload.sub_category if "sub_category" in fields_set else existing_row.get("sub_category")
        eff_color = payload.color if "color" in fields_set else existing_row.get("color")
        main_cat, sub_cat, color_code = _validate_category_and_color(eff_main, eff_sub, eff_color)
        update_data["main_category"] = main_cat
        update_data["sub_category"] = sub_cat
        update_data["color"] = color_code

    item_type = existing_row.get("type")
    if item_type == "FOUND":
        if "verification_question" in fields_set:
            update_data["verification_question"] = (payload.verification_question or "").strip() or None
        if "custody_type" in fields_set and payload.custody_type is not None:
            update_data["custody_type"] = payload.custody_type
        if "custody_note" in fields_set:
            update_data["custody_note"] = (payload.custody_note or "").strip() or None

    if update_data:
        try:
            sb.table("items").update(update_data).eq("id", item_id).execute()
        except Exception as exc:
            if "image_embedding" in update_data and "image_embedding" in str(exc).lower():
                update_data.pop("image_embedding", None)
                sb.table("items").update(update_data).eq("id", item_id).execute()
            elif not _is_missing_custody_column_error(exc):
                raise
            else:
                update_data.pop("image_embedding", None)
                current_out = row_to_item_out(existing_row)
                eff_desc = update_data.get("description", current_out.description)
                eff_custody_type = update_data.pop("custody_type", current_out.custody_type)
                eff_custody_note = update_data.pop("custody_note", current_out.custody_note)
                if item_type == "FOUND":
                    update_data["description"] = encode_legacy_custody_description(
                        eff_desc,
                        eff_custody_type,
                        eff_custody_note,
                    )
                sb.table("items").update(update_data).eq("id", item_id).execute()

    if existing_row.get("status") == "ACTIVE":
        run_matching_for_item(sb, item_id)

    fetched = select_items_safe(sb, [("id", item_id)], limit=1)
    if not fetched:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")
    return row_to_item_out(fetched[0])


@router.delete("/{item_id}", response_model=ItemDeleteOut)
def delete_item(
    item_id: str,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ItemDeleteOut:
    existing = (
        sb.table("items")
        .select("id,user_id")
        .eq("id", item_id)
        .limit(1)
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")
    if str(existing.data[0]["user_id"]) != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Sadece kendi ilanınızı silebilirsiniz.",
        )

    sb.table("items").delete().eq("id", item_id).execute()
    return ItemDeleteOut(deleted=True, id=item_id)


@router.patch("/{item_id}/status", response_model=ItemOut)
def update_item_status(
    item_id: str,
    payload: ItemStatusUpdateRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ItemOut:
    existing = (
        sb.table("items")
        .select("id,user_id")
        .eq("id", item_id)
        .limit(1)
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")
    if str(existing.data[0]["user_id"]) != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Sadece kendi ilanınızın durumunu güncelleyebilirsiniz.",
        )

    sb.table("items").update({"status": payload.status}).eq("id", item_id).execute()
    if payload.status == "ACTIVE":
        run_matching_for_item(sb, item_id)

    fetched = select_items_safe(sb, [("id", item_id)], limit=1)
    if not fetched:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")
    return row_to_item_out(fetched[0])
