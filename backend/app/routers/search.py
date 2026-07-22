"""Search HTTP routes."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.common import Pagination
from app.schemas.document import DocumentRead
from app.schemas.search import SearchResponse, SearchResultItem
from app.services.search import SearchQuery, search_documents

router = APIRouter(prefix="/search", tags=["search"])


@router.get("", response_model=SearchResponse, summary="Search documents")
def search(
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str, Query(min_length=1, max_length=256, description="Search text")],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 20,
    folder_id: Annotated[str | None, Query(max_length=36)] = None,
    category: Annotated[str | None, Query(max_length=64)] = None,
    processing_status: Annotated[str | None, Query(alias="status", max_length=32)] = None,
    favorite: Annotated[bool | None, Query()] = None,
) -> SearchResponse:
    """Search filenames, summaries, extracted text, tags, category, and entities.

    ``page_size`` is capped (max 50) so responses stay bounded. Supports
    folder/category/status/favorite filters alongside the text query.
    """
    query = SearchQuery(
        q=q,
        page=page,
        page_size=page_size,
        folder_id=folder_id,
        category=category,
        status=processing_status,
        favorite=favorite,
    )
    result = search_documents(db, query)
    return SearchResponse(
        query=q,
        items=[
            SearchResultItem(document=DocumentRead.from_model(hit.document), snippet=hit.snippet)
            for hit in result.items
        ],
        pagination=Pagination(
            page=page,
            page_size=page_size,
            total_items=result.total_items,
            total_pages=result.total_pages,
        ),
    )
