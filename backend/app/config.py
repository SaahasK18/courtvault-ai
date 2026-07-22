"""Application configuration loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Runtime configuration for the CourtVault backend."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "CourtVault AI"
    app_env: str = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8000

    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
    )

    database_url: str = "sqlite:///./storage/courtvault.db"

    upload_dir: Path = BACKEND_ROOT / "storage" / "uploads"
    generated_dir: Path = BACKEND_ROOT / "storage" / "generated"
    max_upload_mb: int = 25

    # Maximum characters of extracted text that will later be fed into the AI
    # pipeline. The complete extracted text is still stored in the database;
    # this cap only bounds what's sent to OpenAI.
    max_extraction_chars: int = 200_000

    # --- OpenAI (server-side only, NEVER expose to the client) ---
    openai_api_key: str | None = None
    openai_model: str = "gpt-4o-mini"

    # Master switch for AI processing. When false, document processing and Q&A
    # use a deterministic, offline fallback instead of calling OpenAI. The app
    # may run without OPENAI_API_KEY only when AI_ENABLED is false. Automated
    # tests always inject a mocked service and never make real network calls.
    ai_enabled: bool = True

    openai_timeout_seconds: float = 30.0
    openai_max_output_tokens: int = 4096

    # --- "Ask this document" Q&A ---
    # A basic per-process rate limit (suitable for a single-process prototype)
    # bounding how many questions one client may ask within the window.
    ask_rate_limit_max: int = 20
    ask_rate_limit_window_seconds: float = 60.0

    @model_validator(mode="after")
    def _require_openai_key_when_enabled(self) -> "Settings":
        """Fail fast with a clear, secret-free message on AI misconfiguration.

        The app may run without ``OPENAI_API_KEY`` only when ``AI_ENABLED`` is
        false (deterministic offline fallback). When AI is enabled but no key is
        configured, refuse to start rather than fail silently at request time.
        """
        if self.ai_enabled and not self.openai_api_key:
            raise ValueError(
                "AI_ENABLED is true but OPENAI_API_KEY is not set. "
                "Set OPENAI_API_KEY, or set AI_ENABLED=false to use the offline fallback."
            )
        return self

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_cors(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("upload_dir", "generated_dir", mode="before")
    @classmethod
    def _resolve_path(cls, value: object) -> object:
        if isinstance(value, str):
            path = Path(value)
            return path if path.is_absolute() else (BACKEND_ROOT / path).resolve()
        return value

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
