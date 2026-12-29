from __future__ import annotations

import os
import secrets
from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized, validated application configuration."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application
    app_name: str = "CLARIVO API"
    app_version: str = "1.0.0"
    app_env: str = "development"
    log_level: str = "INFO"
    api_v1_prefix: str = "/api/v1"
    backend_url: str = "http://localhost:8000"
    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Security / Auth
    secret_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440

    # Database
    database_url: str = "sqlite:///./data/clarivo.db"

    # Generative AI (Google Gemini)
    gemini_api_key: str = ""
    gemini_chat_model: str = "gemini-3.5-flash-lite"
    gemini_summary_model: str = "gemini-3.5-flash-lite"
    gemini_embedding_model: str = "models/text-embedding-004"

    # YouTube Data API v3 (optional)
    youtube_api_key: str = ""

    # Vector DB (ChromaDB)
    chroma_persist_directory: str = "./data/chroma"
    chroma_collection_name: str = "clarivo_transcript_chunks"

    # Redis (optional)
    redis_url: str = ""

    # RAG Settings
    chunk_size: int = 900
    chunk_overlap: int = 180
    default_top_k: int = 8
    similarity_threshold: float = 0.25
    max_research_iterations: int = 4
    rate_limit_per_minute: int = 60

    # Optional TTS (AI Podcast)
    tts_provider: str = "none"
    elevenlabs_api_key: str = ""
    openai_api_key: str = ""

    @field_validator("secret_key", mode="before")
    @classmethod
    def ensure_secret_key(cls, v: str) -> str:
        if v and len(v) >= 16 and not v.startswith("replace-with"):
            return v
        env = os.getenv("APP_ENV", "development").lower()
        if env == "production":
            raise ValueError("SECRET_KEY must be set to a strong value in production.")
        return secrets.token_urlsafe(48)

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.gemini_api_key and self.gemini_api_key.strip())

    @property
    def is_youtube_api_configured(self) -> bool:
        return bool(self.youtube_api_key and self.youtube_api_key.strip())

    @property
    def is_tts_configured(self) -> bool:
        if self.tts_provider.lower() == "elevenlabs" and self.elevenlabs_api_key:
            return True
        if self.tts_provider.lower() == "openai" and self.openai_api_key:
            return True
        return False

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache()
def get_settings() -> Settings:
    return Settings()
