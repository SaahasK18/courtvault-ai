"""Bridges extracted document text to the OpenAI service and persists results.

Used both right after upload (once text extraction succeeds) and by the
``POST /api/documents/{id}/reprocess`` endpoint, so the two entry points stay
in sync with a single implementation of the analysis -> persistence flow.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path

from sqlalchemy.orm import Session

from app.config import Settings
from app.models.document import Document, ProcessingStatus
from app.services.extraction import ExtractionError, extract_text
from app.services.openai_service import DocumentProcessingInput, OpenAIService

logger = logging.getLogger(__name__)


async def run_ai_processing(
    db: Session,
    settings: Settings,
    ai_service: OpenAIService,
    document: Document,
) -> None:
    """Run AI analysis for a document that already has extracted text.

    Always leaves ``processing_status`` / ``processing_error`` consistent —
    ``completed`` on success, ``failed`` with a safe message otherwise — and
    never raises. The original file and ``extracted_text`` are preserved
    regardless of outcome. Callers are responsible for committing.
    """
    if not document.extracted_text or not document.extracted_text.strip():
        document.processing_status = ProcessingStatus.FAILED.value
        document.processing_error = "No extracted text is available to analyze."
        return

    document.processing_status = ProcessingStatus.PROCESSING.value
    document.processing_error = None
    db.flush()

    result = await ai_service.process_document(
        DocumentProcessingInput(
            text=document.extracted_text,
            original_filename=document.original_filename,
        )
    )

    if not result.success or result.analysis is None:
        document.processing_status = ProcessingStatus.FAILED.value
        document.processing_error = result.error or "AI processing failed."
        return

    analysis = result.analysis
    document.summary = analysis.summary
    document.markdown_content = analysis.markdown
    document.category = analysis.category
    document.tags_json = json.dumps(analysis.tags)
    document.entities_json = analysis.entities.model_dump_json()
    document.key_takeaways_json = json.dumps(analysis.key_takeaways)
    document.markdown_path = _write_markdown(settings, document, analysis.markdown)

    document.processing_status = ProcessingStatus.COMPLETED.value
    document.processing_error = None


async def reprocess_document(
    db: Session,
    settings: Settings,
    ai_service: OpenAIService,
    document: Document,
) -> None:
    """Re-run the AI pipeline for an existing document.

    If extracted text is missing (e.g. the original extraction failed), this
    first attempts to re-extract it from the preserved original file before
    invoking the model again. Never raises.
    """
    if not document.extracted_text or not document.extracted_text.strip():
        try:
            document.extracted_text = extract_text(
                document.extension, Path(document.file_path)
            )
        except ExtractionError as exc:
            document.processing_status = ProcessingStatus.FAILED.value
            document.processing_error = str(exc)
            return
        except Exception:
            logger.error("Unexpected error re-extracting text during reprocess", exc_info=True)
            document.processing_status = ProcessingStatus.FAILED.value
            document.processing_error = "Unable to re-extract text from the stored file."
            return

    await run_ai_processing(db, settings, ai_service, document)


def _write_markdown(settings: Settings, document: Document, markdown: str) -> str | None:
    """Write generated markdown under storage/generated. Never raises."""
    try:
        settings.generated_dir.mkdir(parents=True, exist_ok=True)
        path = settings.generated_dir / f"{document.id}.md"
        path.write_text(markdown, encoding="utf-8")
        return str(path)
    except OSError:
        logger.error("Failed to write generated markdown to storage", exc_info=True)
        return None
