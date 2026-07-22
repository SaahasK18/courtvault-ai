"""Tests for Pydantic schema serialization."""

from __future__ import annotations

import json
from datetime import datetime, timezone

import pytest

from app.models.document import Document, ProcessingStatus
from app.models.folder import Folder
from app.schemas.common import Pagination, safe_json_loads
from app.schemas.document import DocumentList, DocumentRead
from app.schemas.folder import FolderRead


def _make_orm_document(**overrides: object) -> Document:
    """Build an unsaved Document ORM instance with sensible defaults."""
    now = datetime.now(timezone.utc)
    values: dict[str, object] = {
        "id": "11111111-1111-1111-1111-111111111111",
        "original_filename": "opponent-scout.pdf",
        "stored_filename": "stored.pdf",
        "mime_type": "application/pdf",
        "extension": "pdf",
        "size_bytes": 2048,
        "file_path": "/internal/uploads/stored.pdf",  # MUST NEVER be serialized
        "markdown_path": None,
        "folder_id": None,
        "extracted_text": "raw text",
        "summary": "Short summary.",
        "markdown_content": "# Doc",
        "category": "scouting",
        "tags_json": json.dumps(["defense", "pnr"]),
        "entities_json": json.dumps({"players": ["Doncic", "Irving"]}),
        "key_takeaways_json": json.dumps(["Switch on ball screens"]),
        "processing_status": ProcessingStatus.COMPLETED.value,
        "processing_error": None,
        "is_favorite": True,
        "file_hash": "a" * 64,
        "created_at": now,
        "updated_at": now,
    }
    values.update(overrides)
    return Document(**values)


def test_folder_read_from_orm() -> None:
    now = datetime.now(timezone.utc)
    folder = Folder(
        id="22222222-2222-2222-2222-222222222222",
        name="Playbooks",
        parent_id=None,
        created_at=now,
        updated_at=now,
    )

    dto = FolderRead.from_model(folder)

    assert dto.id == folder.id
    assert dto.name == "Playbooks"
    assert dto.parent_id is None
    assert dto.created_at == now


def test_document_read_parses_json_fields() -> None:
    dto = DocumentRead.from_model(_make_orm_document())

    assert dto.tags == ["defense", "pnr"]
    assert dto.entities == {"players": ["Doncic", "Irving"]}
    assert dto.key_takeaways == ["Switch on ball screens"]
    assert dto.has_markdown is False


def test_document_read_never_exposes_filesystem_paths() -> None:
    dto = DocumentRead.from_model(_make_orm_document(markdown_path="/internal/gen/x.md"))
    dumped = dto.model_dump()

    assert "file_path" not in dumped
    assert "markdown_path" not in dumped
    assert dumped["has_markdown"] is True

    # Also check the JSON representation used on the wire.
    body = dto.model_dump_json()
    assert "/internal/" not in body


def test_document_read_tolerates_malformed_json_columns() -> None:
    doc = _make_orm_document(
        tags_json="not-json",
        entities_json="[]",  # wrong shape (list where dict expected)
        key_takeaways_json="",
    )

    dto = DocumentRead.from_model(doc)

    assert dto.tags == []
    assert dto.entities == {}
    assert dto.key_takeaways == []


def test_pagination_rejects_negative_page() -> None:
    with pytest.raises(ValueError):
        Pagination(page=0, page_size=10, total_items=0, total_pages=0)


def test_document_list_round_trip() -> None:
    dto = DocumentRead.from_model(_make_orm_document())
    listing = DocumentList(
        items=[dto],
        pagination=Pagination(page=1, page_size=20, total_items=1, total_pages=1),
    )

    payload = listing.model_dump()
    assert payload["pagination"] == {
        "page": 1,
        "page_size": 20,
        "total_items": 1,
        "total_pages": 1,
    }
    assert len(payload["items"]) == 1
    assert payload["items"][0]["id"] == dto.id


def test_safe_json_loads_fallbacks() -> None:
    assert safe_json_loads(None, []) == []
    assert safe_json_loads("", {"k": "v"}) == {"k": "v"}
    assert safe_json_loads("[1,2,3]", []) == [1, 2, 3]
    assert safe_json_loads("garbage", []) == []
