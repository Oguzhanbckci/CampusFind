"""Ilan olusturma, listeleme, detay, durum guncelleme ve fotograf yukleme."""

from io import BytesIO
from typing import Any, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from supabase import Client

from app.core.deps import get_current_user, get_optional_user, require_supabase
from app.core.taxonomy import CATEGORY_TAXONOMY, COLORS, normalize_code, normalize_turkish
from app.schemas import (
    ItemCreateRequest,
    ItemMatchOut,
    ItemOut,
    ItemStatusUpdateRequest,
    PhotoUploadResponse,
    UserProfile,
)
from app.services.matching_service import (
    ITEM_SELECT,
    list_matches_for_item,
    row_to_item_out,
    run_matching_for_item,
)

router = APIRouter(prefix="/api/v1/items", tags=["İlanlar"])

STORAGE_BUCKET = "item-photos"
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB


def _ensure_bucket_exists(sb: Client) -> None:
    try:
        sb.storage.get_bucket(STORAGE_BUCKET)
    except Exception:
        try:
            sb.storage.create_bucket(STORAGE_BUCKET, options={"public": True})
        except Exception:
            pass


def _process_image_to_jpeg(raw_bytes: bytes) -> bytes:
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode != "RGB":
                img = img.convert("RGB")
            img.thumbnail((1280, 1280))
            out = BytesIO()
            img.save(out, format="JPEG", quality=82, optimize=True)
            return out.getvalue()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz görsel dosyası.",
        ) from exc


@router.post("/upload-photo", response_model=PhotoUploadResponse)
async def upload_item_photo(
    file: UploadFile = File(...),
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> PhotoUploadResponse:
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Boş dosya yüklendi.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Fotoğraf boyutu en fazla 10 MB olabilir.",
        )

    jpeg_bytes = _process_image_to_jpeg(raw_bytes)
    _ensure_bucket_exists(sb)

    storage_path = f"{current_user.id}/{uuid4().hex}.jpg"
    try:
        sb.storage.from_(STORAGE_BUCKET).upload(
            path=storage_path,
            file=jpeg_bytes,
            file_options={"content-type": "image/jpeg"},
        )
        public_url = sb.storage.from_(STORAGE_BUCKET).get_public_url(storage_path).rstrip("?")
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Fotoğraf depolama alanına yüklenemedi: {exc}",
        ) from exc

    return PhotoUploadResponse(photo_url=public_url, storage_path=storage_path)


@router.post("", status_code=201, response_model=ItemOut)
def create_item(
    payload: ItemCreateRequest,
    current_user: UserProfile = Depends(get_current_user),
    sb: Client = Depends(require_supabase),
) -> ItemOut:
    main_cat = normalize_code(payload.main_category)
    if main_cat not in CATEGORY_TAXONOMY:
        raise HTTPException(status_code=422, detail="Geçersiz ana kategori.")

    sub_cat: str | None = None
    if payload.sub_category:
        normalized_sub = normalize_code(payload.sub_category)
        allowed_subs = CATEGORY_TAXONOMY[main_cat]["subcategories"]
        if normalized_sub not in allowed_subs:
            raise HTTPException(status_code=422, detail="Geçersiz alt kategori.")
        sub_cat = normalized_sub

    color_code: str | None = None
    if payload.color:
        normalized_color = normalize_code(payload.color)
        if normalized_color not in COLORS:
            raise HTTPException(status_code=422, detail="Geçersiz renk seçimi.")
        color_code = normalized_color

    verification_question: str | None = None
    if payload.type == "FOUND" and payload.verification_question:
        cleaned_question = payload.verification_question.strip()
        verification_question = cleaned_question or None

    insert_data: dict[str, Any] = {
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

    inserted = sb.table("items").insert(insert_data).execute()
    if not inserted.data:
        raise HTTPException(status_code=500, detail="İlan kaydedilemedi.")

    created_id = str(inserted.data[0]["id"])
    run_matching_for_item(sb, created_id)

    fetched = sb.table("items").select(ITEM_SELECT).eq("id", created_id).limit(1).execute()
    if fetched.data:
        return row_to_item_out(fetched.data[0])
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
    current_user: UserProfile | None = Depends(get_optional_user),
    sb: Client = Depends(require_supabase),
) -> list[ItemOut]:
    if mine and current_user is None:
        raise HTTPException(
            status_code=401,
            detail="Kendi ilanlarınızı görmek için giriş yapmalısınız.",
        )

    query = sb.table("items").select(ITEM_SELECT)

    if mine and current_user is not None:
        query = query.eq("user_id", current_user.id)
    if type is not None:
        query = query.eq("type", type)
    if main_category:
        query = query.eq("main_category", normalize_code(main_category))
    if location_id is not None:
        query = query.eq("location_id", location_id)
    if status != "ALL":
        query = query.eq("status", status)

    search_limit = min(max(limit * 3, 100), 200) if (q and q.strip()) else limit
    result = query.order("created_at", desc=True).limit(search_limit).execute()
    rows = result.data or []

    if q and q.strip():
        needle = normalize_turkish(q)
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
                if len(filtered) >= limit:
                    break
        rows = filtered

    return [row_to_item_out(row) for row in rows[:limit]]


@router.get("/{item_id}", response_model=ItemOut)
def get_item_detail(
    item_id: str,
    sb: Client = Depends(require_supabase),
) -> ItemOut:
    result = sb.table("items").select(ITEM_SELECT).eq("id", item_id).limit(1).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")
    return row_to_item_out(result.data[0])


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

    fetched = sb.table("items").select(ITEM_SELECT).eq("id", item_id).limit(1).execute()
    if not fetched.data:
        raise HTTPException(status_code=404, detail="İlan bulunamadı.")
    return row_to_item_out(fetched.data[0])
