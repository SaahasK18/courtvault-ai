"""Upload orchestration: validation, hashing, dedupe, storage, and extraction.

Kept out of the router layer per project convention. Every public function
here is designed to never raise for "expected" failure modes (bad extension,
empty file, duplicate, corrupt document, image-only PDF) — those are captured
in the returned ``UploadOutcome`` so a multi-file upload can report partial
success without one bad file discarding the others.
"""

from __future__ import annotations

import hashlib
import logging
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.document import Document, ProcessingStatus
from app.services.ai_processing import run_ai_processing
from app.services.extraction import ExtractionError, extract_text
from app.services.openai_service import OpenAIService
from app.services.validation import UploadValidationError, sanitize_filename, validate_upload

logger = logging.getLogger(__name__)

UploadStatus = str  # "created" | "duplicate" | "rejected"


@dataclass(slots=True, frozen=True)
class UploadOutcome:
    """Result of attempting to ingest a single uploaded file."""

    filename: str
    status: UploadStatus
    document: Document | None = None
    duplicate_of: str | None = None
    error: str | None = None


def cleanup_file(path: Path) -> None:
    """Best-effort removal of a partially written file. Never raises."""
    try:
        path.unlink(missing_ok=True)
    except OSError:  # pragma: no cover - defensive; filesystem edge cases
        logger.warning("Failed to clean up partial upload file", exc_info=True)


def _hash_bytes(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def _find_duplicate(db: Session, file_hash: str) -> Document | None:
    stmt = select(Document).where(Document.file_hash == file_hash)
    return db.execute(stmt).scalars().first()


async def process_upload(
    db: Session,
    settings: Settings,
    ai_service: OpenAIService,
    *,
    raw_filename: str | None,
    content: bytes,
    folder_id: str | None,
) -> UploadOutcome:
    """Validate, store, extract text, and run AI analysis for one uploaded file.

    The caller owns the transaction: on a "created" outcome, the ``Document``
    has been added and flushed (so it has an id) but not committed — the
    caller must commit. On "duplicate" or "rejected", nothing is left pending
    on the session.
    """
    display_name = sanitize_filename(raw_filename)

    try:
        extension, mime_type = validate_upload(
            original_filename=raw_filename,
            content=content,
            max_size_bytes=settings.max_upload_bytes,
        )
    except UploadValidationError as exc:
        return UploadOutcome(filename=display_name, status="rejected", error=str(exc))

    file_hash = _hash_bytes(content)

    existing = _find_duplicate(db, file_hash)
    if existing is not None:
        return UploadOutcome(
            filename=display_name,
            status="duplicate",
            duplicate_of=existing.id,
            error="An identical file has already been uploaded.",
        )

    stored_filename = f"{uuid4()}{extension}"
    stored_path = settings.upload_dir / stored_filename

    try:
        stored_path.write_bytes(content)
    except OSError:
        logger.error("Failed to write uploaded file to storage", exc_info=True)
        return UploadOutcome(
            filename=display_name,
            status="rejected",
            error="The server could not save this file. Please try again.",
        )

    document = Document(
        original_filename=display_name,
        stored_filename=stored_filename,
        mime_type=mime_type,
        extension=extension,
        size_bytes=len(content),
        file_path=str(stored_path),
        folder_id=folder_id,
        processing_status=ProcessingStatus.PROCESSING.value,
        file_hash=file_hash,
        tags_json="[]",
        entities_json="{}",
        key_takeaways_json="[]",
    )

    try:
        db.add(document)
        db.flush()
    except Exception:
        db.rollback()
        cleanup_file(stored_path)
        logger.error("Failed to persist document record after upload", exc_info=True)
        return UploadOutcome(
            filename=display_name,
            status="rejected",
            error="The server could not save this document record. Please try again.",
        )

    _run_extraction(document, extension, stored_path)

    if document.processing_status == ProcessingStatus.COMPLETED.value:
        await run_ai_processing(db, settings, ai_service, document)

    db.flush()
    db.refresh(document)

    return UploadOutcome(filename=display_name, status="created", document=document)


def _run_extraction(document: Document, extension: str, stored_path: Path) -> None:
    """Extract text for a document, always leaving processing state consistent.

    The original file and the document record are preserved even when
    extraction fails (e.g. an image-only PDF) — only the processing status and
    error message reflect the failure.
    """
    try:
        extracted = extract_text(extension, stored_path)
    except ExtractionError as exc:
        document.processing_status = ProcessingStatus.FAILED.value
        document.processing_error = str(exc)
        return
    except Exception:
        logger.error("Unexpected error during text extraction", exc_info=True)
        document.processing_status = ProcessingStatus.FAILED.value
        document.processing_error = "Text extraction failed unexpectedly."
        return

    document.extracted_text = extracted
    document.processing_status = ProcessingStatus.COMPLETED.value
    document.processing_error = None
