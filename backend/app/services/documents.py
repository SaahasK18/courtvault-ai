"""Document business logic (kept out of the router layer)."""

from __future__ import annotations

import json
import logging
import math
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.document import Document
from app.models.folder import Folder
from app.schemas.common import DocumentSortBy, SortOrder

logger = logging.getLogger(__name__)


_SORTABLE_COLUMNS = {
    "created_at": Document.created_at,
    "updated_at": Document.updated_at,
    "original_filename": Document.original_filename,
    "size_bytes": Document.size_bytes,
}


@dataclass(slots=True, frozen=True)
class DocumentQuery:
    """Filter / sort / paginate options for a document listing."""

    page: int
    page_size: int
    folder_id: str | None
    search: str | None
    category: str | None
    status: str | None
    favorite: bool | None
    sort_by: DocumentSortBy
    sort_order: SortOrder


@dataclass(slots=True, frozen=True)
class DocumentPage:
    """Paged result of a document listing."""

    items: list[Document]
    total_items: int
    total_pages: int


def list_documents(db: Session, query: DocumentQuery) -> DocumentPage:
    """Return a paged, filtered, sorted slice of documents."""
    stmt = select(Document)

    if query.folder_id is not None:
        stmt = stmt.where(Document.folder_id == query.folder_id)
    if query.search:
        pattern = f"%{query.search.strip()}%"
        stmt = stmt.where(Document.original_filename.ilike(pattern))
    if query.category:
        stmt = stmt.where(Document.category == query.category)
    if query.status:
        stmt = stmt.where(Document.processing_status == query.status)
    if query.favorite is not None:
        stmt = stmt.where(Document.is_favorite.is_(query.favorite))

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total_items = int(db.execute(count_stmt).scalar_one() or 0)

    column = _SORTABLE_COLUMNS[query.sort_by]
    stmt = stmt.order_by(column.desc() if query.sort_order == "desc" else column.asc())
    stmt = stmt.offset((query.page - 1) * query.page_size).limit(query.page_size)

    items = list(db.execute(stmt).scalars().all())
    total_pages = math.ceil(total_items / query.page_size) if query.page_size else 0

    return DocumentPage(items=items, total_items=total_items, total_pages=total_pages)


def get_document(db: Session, document_id: str) -> Document | None:
    """Fetch a document by id or None if missing."""
    return db.get(Document, document_id)


def update_document(
    db: Session,
    document: Document,
    *,
    original_filename: str | None = None,
    folder_id: str | None = None,
    folder_id_provided: bool = False,
    category: str | None = None,
    category_provided: bool = False,
    is_favorite: bool | None = None,
    tags: list[str] | None = None,
) -> Document:
    """Apply a partial update to a document's user-editable metadata.

    ``folder_id_provided`` / ``category_provided`` distinguish "unset" from
    "explicitly clear to null" for nullable fields, since ``None`` is a valid
    value for both.
    """
    if original_filename is not None:
        document.original_filename = original_filename
    if folder_id_provided:
        document.folder_id = folder_id
    if category_provided:
        document.category = category
    if is_favorite is not None:
        document.is_favorite = is_favorite
    if tags is not None:
        document.tags_json = json.dumps([str(t) for t in tags])

    db.flush()
    db.refresh(document)
    return document


def folder_exists(db: Session, folder_id: str) -> bool:
    """Return True if a folder with the given id exists."""
    return db.execute(
        select(func.count()).select_from(Folder).where(Folder.id == folder_id)
    ).scalar_one() > 0


def _remove_file(path_str: str | None) -> None:
    """Best-effort deletion of a stored file. Never raises."""
    if not path_str:
        return
    try:
        Path(path_str).unlink(missing_ok=True)
    except OSError:
        logger.warning("Failed to remove stored file during document deletion", exc_info=True)


def delete_document(db: Session, settings: Settings, document: Document) -> None:
    """Delete a document's DB record, original file, and generated markdown.

    File removal is best-effort and always precedes committing the row
    deletion by the caller. The generated markdown is removed both via the
    stored ``markdown_path`` and the conventional ``{id}.md`` location, so a
    record with a missing path still gets cleaned up.
    """
    _remove_file(document.file_path)
    _remove_file(document.markdown_path)

    conventional_markdown = settings.generated_dir / f"{document.id}.md"
    _remove_file(str(conventional_markdown))

    db.delete(document)
    db.flush()
