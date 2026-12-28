from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.db import is_supabase_configured
from app.core.taxonomy import get_taxonomy_payload
from app.matching.v1_scorer import ALGORITHM_VERSION_V1, score_pair_v1
from app.routers.auth import router as auth_router
from app.routers.claims import router as claims_router
from app.routers.items import router as items_router
from app.routers.locations import router as locations_router
from app.routers.notifications import router as notifications_router
from app.routers.stats import router as stats_router
from app.schemas import MatchPreviewRequest, MatchResult

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Kastamonu Üniversitesi — Kuzeykent Yerleşkesi Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi API'si. "
        "Faz 1 (Auth, Lokasyon, İlan CRUD), Faz 2 (Otomatik V1 Eşleştirme & Bildirimler) ve "
        "Faz 3 (Doğrulama Talebi, Güvenli Sohbet, QR/Kod Teslim, Yerleşke İstatistikleri) aktiftir."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(locations_router)
app.include_router(items_router)
app.include_router(notifications_router)
app.include_router(claims_router)
app.include_router(stats_router)


@app.get("/health", tags=["Sistem"])
def health_check() -> dict[str, str | bool]:
    return {
        "status": "ok",
        "service": settings.app_name,
        "campus": settings.campus_name,
        "version": settings.app_version,
        "matching_engine": ALGORITHM_VERSION_V1,
        "supabase_configured": is_supabase_configured(),
    }


@app.get("/api/v1/taxonomy", tags=["Sözlük"])
def read_taxonomy() -> dict:
    return get_taxonomy_payload()


@app.post("/api/v1/match/preview", response_model=MatchResult, tags=["Eşleştirme"])
def preview_match(payload: MatchPreviewRequest) -> MatchResult:
    return score_pair_v1(
        lost_item=payload.lost_item,
        found_item=payload.found_item,
        notify_threshold=settings.match_notify_threshold,
        candidate_threshold=settings.match_candidate_threshold,
    )
