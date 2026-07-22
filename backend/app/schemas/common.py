"""Shared schema utilities."""

from __future__ import annotations

import json
from typing import Any, Literal, TypeAlias

from pydantic import BaseModel, Field

SortOrder: TypeAlias = Literal["asc", "desc"]
DocumentSortBy: TypeAlias = Literal[
    "created_at", "updated_at", "original_filename", "size_bytes"
]


class Pagination(BaseModel):
    """Pagination metadata returned with list responses."""

    page: int = Field(ge=1)
    page_size: int = Field(ge=1)
    total_items: int = Field(ge=0)
    total_pages: int = Field(ge=0)


def safe_json_loads(raw: str | None, default: Any) -> Any:
    """Parse a JSON string and fall back to ``default`` on any error.

    Used at the API boundary to convert the model's Text-stored JSON columns
    into structured Python data without ever raising for a malformed row.
    """
    if raw is None or raw == "":
        return default
    try:
        return json.loads(raw)
    except (ValueError, TypeError):
        return default
