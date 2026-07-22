"""Document request and response schemas.

The response schemas parse the ORM's JSON string columns into structured
Python (lists / dicts) and deliberately omit any absolute server filesystem
path.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.document import Document
from app.schemas.common import Pagination, safe_json_loads


class DocumentUpdate(BaseModel):
    """Payload for ``PATCH /api/documents/{id}``.

    Only user-editable metadata may change through this endpoint. Server-owned
    fields (paths, hashes, processing status, extracted text) are not exposed.
    """

    original_filename: str | None = Field(default=None, min_length=1, max_length=512)
    folder_id: str | None = Field(default=None, max_length=36)
    category: str | None = Field(default=None, max_length=64)
    is_favorite: bool | None = None
    tags: list[str] | None = None


class DocumentRead(BaseModel):
    """Public representation of a document.

    Deliberately omits server-only fields: ``file_path``, ``markdown_path``,
    and ``stored_filename`` are never exposed to clients.
    """

    model_config = ConfigDict(from_attributes=True)

    id: str
    original_filename: str
    mime_type: str
    extension: str
    size_bytes: int
    folder_id: str | None
    summary: str | None
    category: str | None
    tags: list[str]
    entities: dict[str, Any]
    key_takeaways: list[str]
    processing_status: str
    processing_error: str | None
    is_favorite: bool
    file_hash: str
    has_markdown: bool
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_model(cls, doc: Document) -> "DocumentRead":
        """Serialize a Document ORM instance into a public DTO."""
        return cls(**_base_fields(doc))


class DocumentDetail(DocumentRead):
    """Full document details, including the extracted and generated text.

    Used by ``GET /api/documents/{id}``. Still omits all filesystem paths and
    the stored filename.
    """

    extracted_text: str | None
    markdown_content: str | None

    @classmethod
    def from_model(cls, doc: Document) -> "DocumentDetail":
        return cls(
            **_base_fields(doc),
            extracted_text=doc.extracted_text,
            markdown_content=doc.markdown_content,
        )


class DocumentList(BaseModel):
    """Paginated list of documents."""

    items: list[DocumentRead]
    pagination: Pagination


class DocumentAskRequest(BaseModel):
    """Payload for ``POST /api/documents/{id}/ask``.

    ``question`` is bounded in length and must contain non-whitespace text.
    """

    question: str = Field(min_length=1, max_length=1000)

    @field_validator("question")
    @classmethod
    def _require_nonempty(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Question must not be empty.")
        return stripped


class DocumentAskResponse(BaseModel):
    """Answer to a single-document question, grounded only in that document.

    When ``supported`` is false, the answer is an explicit "not found in this
    document" message and ``excerpts`` is empty.
    """

    answer: str
    supported: bool
    excerpts: list[str] = Field(default_factory=list)


UploadItemStatus = Literal["created", "duplicate", "rejected"]


class DocumentUploadItem(BaseModel):
    """Per-file outcome within a (possibly multi-file) upload request."""

    filename: str
    status: UploadItemStatus
    document: DocumentRead | None = None
    duplicate_of: str | None = Field(
        default=None, description="ID of the existing document with identical content."
    )
    error: str | None = None


class DocumentUploadResponse(BaseModel):
    """Response returned from ``POST /api/documents/upload``.

    One item per submitted file, in the same order. A single invalid or
    duplicate file never discards the others — check each item's ``status``.
    """

    results: list[DocumentUploadItem]


def _base_fields(doc: Document) -> dict[str, Any]:
    """Shared public field mapping for a document, minus server-only data."""
    return {
        "id": doc.id,
        "original_filename": doc.original_filename,
        "mime_type": doc.mime_type,
        "extension": doc.extension,
        "size_bytes": doc.size_bytes,
        "folder_id": doc.folder_id,
        "summary": doc.summary,
        "category": doc.category,
        "tags": _as_str_list(safe_json_loads(doc.tags_json, [])),
        "entities": _as_str_keyed_dict(safe_json_loads(doc.entities_json, {})),
        "key_takeaways": _as_str_list(safe_json_loads(doc.key_takeaways_json, [])),
        "processing_status": doc.processing_status,
        "processing_error": doc.processing_error,
        "is_favorite": doc.is_favorite,
        "file_hash": doc.file_hash,
        "has_markdown": doc.markdown_path is not None,
        "created_at": doc.created_at,
        "updated_at": doc.updated_at,
    }


def _as_str_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(item) for item in value if item is not None]


def _as_str_keyed_dict(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        return {}
    return {str(k): v for k, v in value.items()}
