"""Document ORM model."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import StrEnum
from typing import TYPE_CHECKING
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.folder import Folder


def _new_uuid() -> str:
    return str(uuid4())


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ProcessingStatus(StrEnum):
    """Lifecycle states for background document processing."""

    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class Document(Base):
    """A single uploaded document plus its extracted / AI-generated content."""

    __tablename__ = "documents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)

    # File identity
    original_filename: Mapped[str] = mapped_column(String(512), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    mime_type: Mapped[str] = mapped_column(String(127), nullable=False)
    extension: Mapped[str] = mapped_column(String(16), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)

    # Server-side paths (NEVER surfaced to the frontend)
    file_path: Mapped[str] = mapped_column(String(1024), nullable=False)
    markdown_path: Mapped[str | None] = mapped_column(String(1024), nullable=True)

    # Organization
    folder_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("folders.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Extracted + generated content
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    markdown_content: Mapped[str | None] = mapped_column(Text, nullable=True)

    # AI-derived metadata (stored as JSON strings; parsed at the API boundary)
    category: Mapped[str | None] = mapped_column(String(64), nullable=True)
    tags_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    entities_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    key_takeaways_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")

    # Processing lifecycle
    processing_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=ProcessingStatus.PENDING.value,
    )
    processing_error: Mapped[str | None] = mapped_column(Text, nullable=True)

    # User flags
    is_favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    # Content-addressable hash for dedupe / integrity
    file_hash: Mapped[str] = mapped_column(String(64), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utcnow,
        onupdate=_utcnow,
    )

    folder: Mapped["Folder | None"] = relationship("Folder", back_populates="documents")

    __table_args__ = (
        Index("ix_documents_original_filename", "original_filename"),
        Index("ix_documents_category", "category"),
        Index("ix_documents_processing_status", "processing_status"),
        Index("ix_documents_folder_id", "folder_id"),
        Index("ix_documents_created_at", "created_at"),
        Index("ix_documents_file_hash", "file_hash"),
    )

    def __repr__(self) -> str:  # pragma: no cover - debug helper
        return (
            f"<Document id={self.id!r} original_filename={self.original_filename!r} "
            f"status={self.processing_status!r}>"
        )
