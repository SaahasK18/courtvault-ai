"""Question answering grounded in a single document's extracted text.

Thin orchestration between the documents/AI services and the ``/ask`` route:
it enforces that a document has answerable text and maps AI failures onto the
shared error envelope, without leaking any internal detail.
"""

from __future__ import annotations

from app.errors import BadRequestError, ai_request_failed
from app.models.document import Document
from app.services.openai_service import DocumentAnswer, OpenAIService


async def answer_document_question(
    ai_service: OpenAIService,
    document: Document,
    question: str,
) -> DocumentAnswer:
    """Answer ``question`` using only ``document``'s extracted text.

    Raises ``BadRequestError`` when the document has no extracted text to draw
    from, and a 502 ``AppError`` when the AI request itself fails. The returned
    answer may be unsupported (``supported=False``) when the document doesn't
    address the question.
    """
    if not document.extracted_text or not document.extracted_text.strip():
        raise BadRequestError(
            "This document has no extracted text to answer questions from.",
            code="DOCUMENT_NOT_READY",
        )

    result = await ai_service.ask_document(
        question=question,
        text=document.extracted_text,
        filename=document.original_filename,
    )
    if not result.success or result.answer is None:
        raise ai_request_failed()

    return result.answer
