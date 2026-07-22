"""Health-check router."""

from __future__ import annotations

from fastapi import APIRouter

from app.config import get_settings
from app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])

API_VERSION = "0.1.0"


@router.get("/health", response_model=HealthResponse, summary="Service health probe")
def get_health() -> HealthResponse:
    """Return service liveness information.

    This endpoint is safe to expose publicly: it never returns secrets, stack
    traces, or internal state.
    """
    settings = get_settings()
    return HealthResponse(
        status="ok",
        app=settings.app_name,
        env=settings.app_env,
        version=API_VERSION,
    )
