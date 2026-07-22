"""Statistics HTTP routes."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.document import DocumentRead
from app.schemas.stats import StatsResponse
from app.services.stats import compute_stats

router = APIRouter(prefix="/stats", tags=["stats"])


@router.get("", response_model=StatsResponse, summary="Vault statistics")
def get_stats(db: Annotated[Session, Depends(get_db)]) -> StatsResponse:
    stats = compute_stats(db)
    return StatsResponse(
        total_documents=stats.total_documents,
        total_storage_bytes=stats.total_storage_bytes,
        completed_count=stats.completed_count,
        processing_count=stats.processing_count,
        failed_count=stats.failed_count,
        favorite_count=stats.favorite_count,
        documents_by_category=stats.documents_by_category,
        recent_uploads=[DocumentRead.from_model(doc) for doc in stats.recent_uploads],
    )
