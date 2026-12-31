"""Pydantic istek ve yanit semalari paketi."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

CustodyType = Literal["WITH_FINDER", "BUILDING_DESK", "CAMPUS_SECURITY"]
TrustFlagStatus = Literal["NONE", "WATCH", "RESTRICTED"]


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


class HybridMatchPreviewRequest(BaseModel):
    lost_item: ItemInput
    found_item: ItemInput
    lost_image_embedding: list[float] | None = None
    found_image_embedding: list[float] | None = None
    lost_text_embedding: list[float] | None = None
    found_text_embedding: list[float] | None = None


# ---- Faz 1: Auth, Lokasyon ve Ilan semalari ----


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class CampusOtpRequest(BaseModel):
    email: EmailStr | None = None


class CampusOtpRequestOut(BaseModel):
    sent: bool = True
    target_email: str
    expires_in_seconds: int = 600
    demo_otp_code: str | None = None
    message: str


class CampusOtpVerifyRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=6)


class UserProfile(BaseModel):
    id: str
    full_name: str
    email: str
    is_campus_verified: bool
    avatar_url: str | None = None
    trust_score: int = Field(default=100, ge=0, le=100)
    flag_status: TrustFlagStatus = "NONE"
    created_at: datetime | str | None = None


class PublicOwnerOut(BaseModel):
    """KVKK uyumlu herkese acik ilan sahibi bilgisi (e-posta gizlenir)."""

    id: str
    full_name: str
    is_campus_verified: bool


class ClaimPartyOut(BaseModel):
    """Talep ekraninda gosterilen taraf bilgisi (e-posta gizlenir, guven skoru yalnizca bulan icin anlamli)."""

    id: str
    full_name: str
    is_campus_verified: bool
    avatar_url: str | None = None
    trust_score: int = Field(default=100, ge=0, le=100)
    flag_status: TrustFlagStatus = "NONE"
    trust_warning: str | None = None


class UserTrustOut(BaseModel):
    user_id: str
    trust_score: int = Field(..., ge=0, le=100)
    flag_status: TrustFlagStatus
    abuse_risk: float = Field(..., ge=0.0, le=1.0)
    claims_total: int = Field(..., ge=0)
    claims_rejected: int = Field(..., ge=0)
    claims_successful: int = Field(..., ge=0)
    daily_claim_limit: int = Field(..., ge=1)
    today_claims_count: int = Field(..., ge=0)
    reason: str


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
    custody_type: CustodyType = "WITH_FINDER"
    custody_note: str | None = Field(default=None, max_length=200)


class ItemUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=140)
    description: str | None = Field(default=None, max_length=2000)
    main_category: str | None = None
    sub_category: str | None = None
    color: str | None = None
    brand: str | None = Field(default=None, max_length=80)
    location_id: int | None = None
    event_date: date | None = None
    photo_url: str | None = None
    verification_question: str | None = Field(default=None, max_length=240)
    custody_type: CustodyType | None = None
    custody_note: str | None = Field(default=None, max_length=200)


class ItemStatusUpdateRequest(BaseModel):
    status: Literal["ACTIVE", "CLAIMED", "RESOLVED"]


class ItemDeleteOut(BaseModel):
    deleted: bool
    id: str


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
    owner: PublicOwnerOut | None = None
    event_date: date
    photo_url: str | None = None
    has_verification_question: bool = False
    verification_question: str | None = None
    custody_type: CustodyType = "WITH_FINDER"
    custody_note: str | None = None
    created_at: datetime | str | None = None


class Base64PhotoUploadRequest(BaseModel):
    base64_data: str = Field(..., min_length=16)
    mime_type: str | None = Field(default="image/jpeg", max_length=64)


class PhotoUploadResponse(BaseModel):
    photo_url: str
    storage_path: str
    embedding_ready: bool = False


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
    claimer: ClaimPartyOut | None = None
    finder: ClaimPartyOut | None = None
    lost_item: ItemOut | None = None
    found_item: ItemOut | None = None
    verification_question: str | None = None
    verification_answer: str | None = None
    status: Literal["PENDING", "APPROVED", "REJECTED"]
    handover_code: str | None = None
    is_resolved: bool = False
    resolved_at: datetime | str | None = None
    last_message: str | None = None
    last_message_at: datetime | str | None = None
    last_message_sender_id: str | None = None
    message_count: int = 0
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


class CategoryStatOut(BaseModel):
    category_code: str
    label: str
    lost_count: int = 0
    found_count: int = 0
    resolved_count: int = 0
    total_count: int = 0
    share_percent: float = 0.0


class CampusStatsOut(BaseModel):
    campus_name: str
    total_active_lost: int = 0
    total_active_found: int = 0
    total_resolved: int = 0
    total_matches: int = 0
    resolution_rate_percent: float = 0.0
    avg_resolution_hours: float | None = None
    hotspots: list[LocationHotspotOut] = Field(default_factory=list)
    top_categories: list[CategoryStatOut] = Field(default_factory=list)


# ---- TODO_REVIEW_2: KVKK Hesap Silme ve Moderasyon/Sikayet Semalari ----


class AccountDeleteOut(BaseModel):
    deleted: bool = True
    user_id: str


ReportReason = Literal[
    "SPAM_FAKE",
    "INAPPROPRIATE",
    "ABUSE_HARASSMENT",
    "WRONG_INFO",
    "OTHER",
]


class ReportCreateRequest(BaseModel):
    target_type: Literal["ITEM", "CLAIM", "MESSAGE"]
    target_id: str = Field(..., min_length=1, max_length=120)
    reason: ReportReason
    details: str | None = Field(default=None, max_length=600)


class ReportOut(BaseModel):
    id: str
    reporter_id: str
    target_type: str
    target_id: str
    reason: str
    details: str | None = None
    status: str = "OPEN"
    created_at: datetime | str | None = None


class ModerationActionRequest(BaseModel):
    action: Literal["DISMISS", "REMOVE_ITEM", "RESTRICT_USER"]
