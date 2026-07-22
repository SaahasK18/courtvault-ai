"""Full-text-ish search across documents (SQLite ``ILIKE``, prototype-grade)."""

from __future__ import annotations

import math
from dataclasses import dataclass

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.document import Document

_SNIPPET_RADIUS = 80
_MAX_SNIPPET_LEN = 200


@dataclass(slots=True, frozen=True)
class SearchQuery:
    """Options for a document search."""

    q: str
    page: int
    page_size: int
    folder_id: str | None = None
    category: str | None = None
    status: str | None = None
    favorite: bool | None = None


@dataclass(slots=True, frozen=True)
class SearchHit:
    """A matching document plus a best-effort textual snippet."""

    document: Document
    snippet: str | None


@dataclass(slots=True, frozen=True)
class SearchPage:
    items: list[SearchHit]
    total_items: int
    total_pages: int


def search_documents(db: Session, query: SearchQuery) -> SearchPage:
    """Search across filename, summary, extracted text, tags, category, entities.

    Entity fields (players, teams, coaches, competitions, basketball concepts)
    are stored as JSON in ``entities_json``; matching against that column
    covers all of them. Matching is case-insensitive.
    """
    term = query.q.strip()
    if not term:
        return SearchPage(items=[], total_items=0, total_pages=0)

    pattern = f"%{term}%"
    stmt = select(Document).where(
        or_(
            Document.original_filename.ilike(pattern),
            Document.summary.ilike(pattern),
            Document.extracted_text.ilike(pattern),
            Document.category.ilike(pattern),
            Document.tags_json.ilike(pattern),
            Document.entities_json.ilike(pattern),
        )
    )

    if query.folder_id is not None:
        stmt = stmt.where(Document.folder_id == query.folder_id)
    if query.category:
        stmt = stmt.where(Document.category == query.category)
    if query.status:
        stmt = stmt.where(Document.processing_status == query.status)
    if query.favorite is not None:
        stmt = stmt.where(Document.is_favorite.is_(query.favorite))

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total_items = int(db.execute(count_stmt).scalar_one() or 0)

    stmt = stmt.order_by(Document.created_at.desc())
    stmt = stmt.offset((query.page - 1) * query.page_size).limit(query.page_size)
    documents = list(db.execute(stmt).scalars().all())

    hits = [SearchHit(document=doc, snippet=make_snippet(doc, term)) for doc in documents]
    total_pages = math.ceil(total_items / query.page_size) if query.page_size else 0
    return SearchPage(items=hits, total_items=total_items, total_pages=total_pages)


def make_snippet(document: Document, term: str) -> str | None:
    """Return a short window of text around the first match, if practical."""
    lowered_term = term.lower()
    for source in (document.extracted_text, document.summary, document.original_filename):
        snippet = _snippet_from(source, lowered_term)
        if snippet is not None:
            return snippet
    return None


def _snippet_from(text: str | None, lowered_term: str) -> str | None:
    if not text:
        return None
    idx = text.lower().find(lowered_term)
    if idx == -1:
        return None

    start = max(0, idx - _SNIPPET_RADIUS)
    end = min(len(text), idx + len(lowered_term) + _SNIPPET_RADIUS)
    snippet = " ".join(text[start:end].split())

    if start > 0:
        snippet = f"…{snippet}"
    if end < len(text):
        snippet = f"{snippet}…"
    return snippet[:_MAX_SNIPPET_LEN]
