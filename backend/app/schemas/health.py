"""Health-check response schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Payload returned by ``GET /api/health``."""

    status: str = Field(description="Service status, always 'ok' when reachable.")
    app: str = Field(description="Human-readable application name.")
    env: str = Field(description="Runtime environment identifier.")
    version: str = Field(description="Backend API version.")
