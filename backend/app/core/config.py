from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Kastamonu Üniversitesi Kayıp Eşya Eşleştirme API"
    app_version: str = "0.3.0"
    app_env: str = "development"
    campus_name: str = "Kastamonu Üniversitesi — Kuzeykent Yerleşkesi"
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    cors_origins: str = "*"
    match_notify_threshold: float = 0.75
    match_candidate_threshold: float = 0.55
    # 512 MB ucretsiz bulut konteynerlerinde (Render Free) PyTorch/CLIP OOM cokmesini
    # onlemek icin varsayilan kapali; 16 GB RAM / GPU sunucuda ENABLE_CLIP_RUNTIME=true yapilir.
    enable_clip_runtime: bool = False
    # True yapildiginda yeni .kastamonu.edu.tr kayitlari 6 haneli OTP dogrulanana kadar rozet almaz
    require_campus_otp: bool = False
    # Moderasyon ve ilan yasam dongusu ayarlari
    admin_moderation_key: str = ""
    item_expiry_days: int = 30

    @property
    def cors_origin_list(self) -> list[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
