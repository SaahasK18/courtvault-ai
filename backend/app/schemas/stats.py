"""Statistics response schema."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.schemas.document import DocumentRead


class StatsResponse(BaseModel):
    """Aggregate vault statistics for ``GET /api/stats``."""

    total_documents: int
    total_storage_bytes: int
    completed_count: int
    processing_count: int
    failed_count: int
    favorite_count: int
    documents_by_category: dict[str, int] = Field(default_factory=dict)
    recent_uploads: list[DocumentRead] = Field(default_factory=list)
