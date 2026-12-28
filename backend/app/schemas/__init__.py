"""Pydantic istek ve yanit semalari paketi."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class LocationPoint(BaseModel):
    name: str = Field(..., min_length=1, examples=["Bilgehan Bilgili Merkez Kütüphanesi"])
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class ItemInput(BaseModel):
    id: str | None = None
    type: Literal["LOST", "FOUND"]
    title: str = Field(..., min_length=2)
    description: str | None = None
    main_category: str
    sub_category: str | None = None
    color: str | None = None
    brand: str | None = None
    location: LocationPoint | None = None
    event_date: date
    photo_url: str | None = None


class FieldScoreDetail(BaseModel):
    score: float = Field(..., ge=0.0, le=1.0)
    weight_used: float = Field(..., ge=0.0, le=1.0)
    reason: str


class MatchResult(BaseModel):
    total_score: float = Field(..., ge=0.0, le=1.0)
    percentage: int = Field(..., ge=0, le=100)
    confidence_ratio: float = Field(..., ge=0.0, le=1.0)
    decision: Literal["NOTIFY", "CANDIDATE", "IGNORE"]
    algorithm_version: str
    breakdown: dict[str, FieldScoreDetail]


class MatchPreviewRequest(BaseModel):
    lost_item: ItemInput
    found_item: ItemInput


# ---- Faz 1: Auth, Lokasyon ve Ilan semalari ----


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class UserProfile(BaseModel):
    id: str
    full_name: str
    email: str
    is_campus_verified: bool
    created_at: datetime | str | None = None


class CampusLocationOut(BaseModel):
    id: int
    name: str
    zone_code: str
    latitude: float
    longitude: float


class ItemCreateRequest(BaseModel):
    type: Literal["LOST", "FOUND"]
    title: str = Field(..., min_length=3, max_length=140)
    description: str | None = Field(default=None, max_length=2000)
    main_category: str
    sub_category: str | None = None
    color: str | None = None
    brand: str | None = Field(default=None, max_length=80)
    location_id: int | None = None
    event_date: date
    photo_url: str | None = None
    verification_question: str | None = Field(default=None, max_length=240)


class ItemStatusUpdateRequest(BaseModel):
    status: Literal["ACTIVE", "CLAIMED", "RESOLVED"]


class ItemOut(BaseModel):
    id: str
    user_id: str
    type: Literal["LOST", "FOUND"]
    status: Literal["ACTIVE", "CLAIMED", "RESOLVED"]
    title: str
    description: str | None = None
    main_category: str
    sub_category: str | None = None
    color: str | None = None
    brand: str | None = None
    location_id: int | None = None
    location: CampusLocationOut | None = None
    owner: UserProfile | None = None
    event_date: date
    photo_url: str | None = None
    has_verification_question: bool = False
    verification_question: str | None = None
    created_at: datetime | str | None = None


class PhotoUploadResponse(BaseModel):
    photo_url: str
    storage_path: str


# ---- Faz 2: Otomatik Eslestirme ve Bildirim semalari ----


class ItemMatchOut(BaseModel):
    id: str
    lost_item_id: str
    found_item_id: str
    total_score: float = Field(..., ge=0.0, le=1.0)
    percentage: int = Field(..., ge=0, le=100)
    confidence_ratio: float = Field(..., ge=0.0, le=1.0)
    decision: Literal["NOTIFY", "CANDIDATE", "IGNORE"]
    algorithm_version: str
    status: Literal["PENDING", "DISMISSED", "CONFIRMED"]
    score_breakdown: dict[str, FieldScoreDetail]
    counterpart_item: ItemOut | None = None
    created_at: datetime | str | None = None


class NotificationOut(BaseModel):
    id: str
    user_id: str
    match_id: str | None = None
    target_item_id: str | None = None
    counterpart_item_id: str | None = None
    percentage: int | None = None
    title: str
    body: str
    is_read: bool = False
    created_at: datetime | str | None = None


class UnreadCountOut(BaseModel):
    unread_count: int = Field(..., ge=0)


# ---- Faz 3: Sahiplik Dogrulama, Sohbet, QR Teslim ve Kampus Istatistik semalari ----


class ClaimCreateRequest(BaseModel):
    match_id: str | None = None
    found_item_id: str | None = None
    verification_answer: str | None = Field(default=None, max_length=500)


class ClaimReviewRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]


class HandoverVerifyRequest(BaseModel):
    code: str = Field(..., min_length=4, max_length=120)


class ClaimOut(BaseModel):
    id: str
    match_id: str
    claimer_id: str
    finder_id: str
    claimer: UserProfile | None = None
    finder: UserProfile | None = None
    lost_item: ItemOut | None = None
    found_item: ItemOut | None = None
    verification_question: str | None = None
    verification_answer: str | None = None
    status: Literal["PENDING", "APPROVED", "REJECTED"]
    handover_code: str | None = None
    is_resolved: bool = False
    resolved_at: datetime | str | None = None
    created_at: datetime | str | None = None


class MessageCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=1000)


class MessageOut(BaseModel):
    id: str
    claim_id: str
    sender_id: str
    sender_name: str | None = None
    content: str
    created_at: datetime | str | None = None


class LocationHotspotOut(BaseModel):
    location_id: int
    name: str
    zone_code: str
    latitude: float
    longitude: float
    lost_count: int = 0
    found_count: int = 0
    resolved_count: int = 0
    total_count: int = 0


class CampusStatsOut(BaseModel):
    campus_name: str
    total_active_lost: int = 0
    total_active_found: int = 0
    total_resolved: int = 0
    total_matches: int = 0
    hotspots: list[LocationHotspotOut] = Field(default_factory=list)
