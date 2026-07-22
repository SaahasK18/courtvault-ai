"""Aggregate statistics across the document vault."""

from __future__ import annotations

from dataclasses import dataclass, field

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.document import Document, ProcessingStatus

_RECENT_UPLOAD_LIMIT = 5


@dataclass(slots=True)
class VaultStats:
    total_documents: int
    total_storage_bytes: int
    completed_count: int
    processing_count: int
    failed_count: int
    favorite_count: int
    documents_by_category: dict[str, int] = field(default_factory=dict)
    recent_uploads: list[Document] = field(default_factory=list)


def compute_stats(db: Session, recent_limit: int = _RECENT_UPLOAD_LIMIT) -> VaultStats:
    """Compute vault-wide document statistics in a handful of queries."""
    total_documents = int(
        db.execute(select(func.count()).select_from(Document)).scalar_one() or 0
    )
    total_storage_bytes = int(
        db.execute(select(func.coalesce(func.sum(Document.size_bytes), 0))).scalar_one() or 0
    )

    status_rows = db.execute(
        select(Document.processing_status, func.count()).group_by(Document.processing_status)
    ).all()
    status_counts = {status: count for status, count in status_rows}

    favorite_count = int(
        db.execute(
            select(func.count()).select_from(Document).where(Document.is_favorite.is_(True))
        ).scalar_one()
        or 0
    )

    category_rows = db.execute(
        select(Document.category, func.count())
        .where(Document.category.is_not(None))
        .group_by(Document.category)
    ).all()
    documents_by_category = {
        category: count for category, count in category_rows if category is not None
    }

    recent_uploads = list(
        db.execute(
            select(Document).order_by(Document.created_at.desc()).limit(recent_limit)
        ).scalars().all()
    )

    return VaultStats(
        total_documents=total_documents,
        total_storage_bytes=total_storage_bytes,
        completed_count=int(status_counts.get(ProcessingStatus.COMPLETED.value, 0)),
        processing_count=int(status_counts.get(ProcessingStatus.PROCESSING.value, 0)),
        failed_count=int(status_counts.get(ProcessingStatus.FAILED.value, 0)),
        favorite_count=favorite_count,
        documents_by_category=documents_by_category,
        recent_uploads=recent_uploads,
    )
