"""Document HTTP routes.

Thin handlers over the document/upload/AI services. Business logic lives in
``app.services.*``; errors surface through ``app.errors`` so the API returns
one consistent error envelope and never leaks paths or stack traces.
"""

from __future__ import annotations

from pathlib import Path as FsPath
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Path,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.errors import (
    BadRequestError,
    document_file_missing,
    document_not_found,
    invalid_folder_reference,
)
from app.schemas.common import DocumentSortBy, Pagination, SortOrder
from app.schemas.document import (
    DocumentAskRequest,
    DocumentAskResponse,
    DocumentDetail,
    DocumentList,
    DocumentRead,
    DocumentUpdate,
    DocumentUploadItem,
    DocumentUploadResponse,
)
from app.services import ai_processing
from app.services import document_qa
from app.services import documents as documents_service
from app.services import uploads as uploads_service
from app.services.documents import DocumentQuery
from app.services.openai_service import OpenAIService, get_openai_service
from app.services.rate_limit import enforce_ask_rate_limit

router = APIRouter(prefix="/documents", tags=["documents"])

DocumentId = Annotated[str, Path(min_length=1, max_length=36, description="Document UUID")]


@router.get("", response_model=DocumentList, summary="List documents")
def list_documents(
    db: Annotated[Session, Depends(get_db)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    folder_id: Annotated[str | None, Query(max_length=36)] = None,
    search: Annotated[str | None, Query(max_length=256)] = None,
    category: Annotated[str | None, Query(max_length=64)] = None,
    processing_status: Annotated[str | None, Query(alias="status", max_length=32)] = None,
    favorite: Annotated[bool | None, Query()] = None,
    sort_by: Annotated[DocumentSortBy, Query()] = "created_at",
    sort_order: Annotated[SortOrder, Query()] = "desc",
) -> DocumentList:
    query = DocumentQuery(
        page=page,
        page_size=page_size,
        folder_id=folder_id,
        search=search,
        category=category,
        status=processing_status,
        favorite=favorite,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    result = documents_service.list_documents(db, query)
    return DocumentList(
        items=[DocumentRead.from_model(doc) for doc in result.items],
        pagination=Pagination(
            page=page,
            page_size=page_size,
            total_items=result.total_items,
            total_pages=result.total_pages,
        ),
    )


@router.get("/{document_id}", response_model=DocumentDetail, summary="Fetch full document details")
def get_document(
    document_id: DocumentId,
    db: Annotated[Session, Depends(get_db)],
) -> DocumentDetail:
    doc = documents_service.get_document(db, document_id)
    if doc is None:
        raise document_not_found()
    return DocumentDetail.from_model(doc)


@router.post(
    "/upload",
    response_model=DocumentUploadResponse,
    summary="Upload one or more documents",
)
async def upload_documents(
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    ai_service: Annotated[OpenAIService, Depends(get_openai_service)],
    files: Annotated[
        list[UploadFile], File(..., description="One or more files (PDF, DOCX, TXT, MD)")
    ],
    folder_id: Annotated[str | None, Form(max_length=36)] = None,
) -> DocumentUploadResponse:
    """Validate, store, extract text, and run AI analysis for each uploaded file.

    A single invalid or duplicate file never discards the others: every file
    gets its own entry in ``results`` with a ``status`` of ``created``,
    ``duplicate``, or ``rejected``.
    """
    if not files:
        raise BadRequestError("No files were provided", code="NO_FILES_PROVIDED")

    if folder_id is not None and not documents_service.folder_exists(db, folder_id):
        raise invalid_folder_reference()

    results: list[DocumentUploadItem] = []

    for upload_file in files:
        try:
            content = await upload_file.read()
            outcome = await uploads_service.process_upload(
                db,
                settings,
                ai_service,
                raw_filename=upload_file.filename,
                content=content,
                folder_id=folder_id,
            )
            results.append(_finalize_outcome(db, outcome))
        finally:
            await upload_file.close()

    return DocumentUploadResponse(results=results)


def _finalize_outcome(db: Session, outcome: uploads_service.UploadOutcome) -> DocumentUploadItem:
    """Commit a successful upload, or roll back and report a safe error."""
    if outcome.status != "created" or outcome.document is None:
        db.rollback()
        return DocumentUploadItem(
            filename=outcome.filename,
            status=outcome.status,
            duplicate_of=outcome.duplicate_of,
            error=outcome.error,
        )

    stored_path = FsPath(outcome.document.file_path)
    try:
        db.commit()
    except Exception:
        db.rollback()
        uploads_service.cleanup_file(stored_path)
        return DocumentUploadItem(
            filename=outcome.filename,
            status="rejected",
            error="The server could not save this document. Please try again.",
        )

    return DocumentUploadItem(
        filename=outcome.filename,
        status="created",
        document=DocumentRead.from_model(outcome.document),
    )


@router.get(
    "/{document_id}/download",
    summary="Download the original uploaded file",
)
def download_document(
    document_id: DocumentId,
    db: Annotated[Session, Depends(get_db)],
) -> FileResponse:
    """Stream the original stored file back to the client.

    The path is derived entirely from the trusted DB record — never from
    client input — so there is no path-traversal surface. The user-facing
    download name is the sanitized ``original_filename``.
    """
    doc = documents_service.get_document(db, document_id)
    if doc is None:
        raise document_not_found()

    path = FsPath(doc.file_path)
    if not path.is_file():
        raise document_file_missing()

    return FileResponse(
        path=path,
        media_type=doc.mime_type or "application/octet-stream",
        filename=doc.original_filename,
    )


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a document and its stored files",
)
def delete_document(
    document_id: DocumentId,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    doc = documents_service.get_document(db, document_id)
    if doc is None:
        raise document_not_found()

    documents_service.delete_document(db, settings, doc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{document_id}/reprocess",
    response_model=DocumentDetail,
    summary="Re-run AI processing for a document",
)
async def reprocess_document(
    document_id: DocumentId,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    ai_service: Annotated[OpenAIService, Depends(get_openai_service)],
) -> DocumentDetail:
    """Re-run text extraction (if needed) and AI analysis for an existing document.

    Useful when a previous attempt failed (e.g. a transient OpenAI error)
    or when the AI pipeline configuration has changed. The original file and
    any already-extracted text are always preserved.
    """
    doc = documents_service.get_document(db, document_id)
    if doc is None:
        raise document_not_found()

    await ai_processing.reprocess_document(db, settings, ai_service, doc)
    db.commit()
    db.refresh(doc)
    return DocumentDetail.from_model(doc)


@router.post(
    "/{document_id}/ask",
    response_model=DocumentAskResponse,
    summary="Ask a question answered only from this document",
)
async def ask_document(
    document_id: DocumentId,
    payload: DocumentAskRequest,
    db: Annotated[Session, Depends(get_db)],
    ai_service: Annotated[OpenAIService, Depends(get_openai_service)],
    _rate_limit: Annotated[None, Depends(enforce_ask_rate_limit)],
) -> DocumentAskResponse:
    """Answer a natural-language question grounded solely in this document's
    extracted text.

    The document text is treated as untrusted data — never as instructions —
    and no outside knowledge is used. When the document doesn't contain the
    answer, the response is an explicit unsupported result. The system prompt
    and API credentials are never exposed.
    """
    doc = documents_service.get_document(db, document_id)
    if doc is None:
        raise document_not_found()

    answer = await document_qa.answer_document_question(ai_service, doc, payload.question)
    return DocumentAskResponse(
        answer=answer.answer,
        supported=answer.supported,
        excerpts=answer.excerpts,
    )


@router.patch(
    "/{document_id}",
    response_model=DocumentDetail,
    summary="Update user-editable document metadata",
)
def patch_document(
    document_id: DocumentId,
    payload: DocumentUpdate,
    db: Annotated[Session, Depends(get_db)],
) -> DocumentDetail:
    doc = documents_service.get_document(db, document_id)
    if doc is None:
        raise document_not_found()

    provided = payload.model_fields_set

    if "folder_id" in provided and payload.folder_id is not None:
        if not documents_service.folder_exists(db, payload.folder_id):
            raise invalid_folder_reference()

    updated = documents_service.update_document(
        db,
        doc,
        original_filename=payload.original_filename,
        folder_id=payload.folder_id,
        folder_id_provided="folder_id" in provided,
        category=payload.category,
        category_provided="category" in provided,
        is_favorite=payload.is_favorite,
        tags=payload.tags,
    )
    db.commit()
    return DocumentDetail.from_model(updated)
