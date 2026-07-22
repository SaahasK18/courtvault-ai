"""Search request/response schemas."""

from __future__ import annotations

from pydantic import BaseModel

from app.schemas.common import Pagination
from app.schemas.document import DocumentRead


class SearchResultItem(BaseModel):
    """A single search hit: the matching document plus an optional snippet."""

    document: DocumentRead
    snippet: str | None = None


class SearchResponse(BaseModel):
    """Paginated search results."""

    query: str
    items: list[SearchResultItem]
    pagination: Pagination
