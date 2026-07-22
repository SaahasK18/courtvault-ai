"""Tests for ORM model behavior."""

from __future__ import annotations

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.document import Document, ProcessingStatus
from app.models.folder import Folder


def _make_document(**overrides: object) -> Document:
    defaults: dict[str, object] = {
        "original_filename": "scout.pdf",
        "stored_filename": "abc-123.pdf",
        "mime_type": "application/pdf",
        "extension": "pdf",
        "size_bytes": 12_345,
        "file_path": "/tmp/uploads/abc-123.pdf",
        "file_hash": "deadbeef" * 8,
    }
    defaults.update(overrides)
    return Document(**defaults)


def test_folder_defaults_populate(db_session: Session) -> None:
    folder = Folder(name="Scouting Reports")
    db_session.add(folder)
    db_session.commit()
    db_session.refresh(folder)

    assert folder.id
    assert len(folder.id) == 36  # UUID string
    assert folder.parent_id is None
    assert folder.created_at is not None
    assert folder.updated_at is not None


def test_folder_parent_child_relationship(db_session: Session) -> None:
    parent = Folder(name="Playbooks")
    db_session.add(parent)
    db_session.flush()

    child = Folder(name="Zone Offense", parent_id=parent.id)
    db_session.add(child)
    db_session.commit()

    db_session.refresh(parent)
    db_session.refresh(child)

    assert child.parent is not None
    assert child.parent.id == parent.id
    assert child.id in {c.id for c in parent.children}


def test_folder_cannot_directly_parent_itself(db_session: Session) -> None:
    folder = Folder(name="Standalone")
    db_session.add(folder)
    db_session.flush()

    folder.parent_id = folder.id
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_document_defaults_populate(db_session: Session) -> None:
    doc = _make_document()
    db_session.add(doc)
    db_session.commit()
    db_session.refresh(doc)

    assert doc.id and len(doc.id) == 36
    assert doc.processing_status == ProcessingStatus.PENDING.value
    assert doc.is_favorite is False
    assert doc.tags_json == "[]"
    assert doc.entities_json == "{}"
    assert doc.key_takeaways_json == "[]"
    assert doc.folder_id is None
    assert doc.markdown_path is None
    assert doc.created_at is not None
    assert doc.updated_at is not None


def test_document_belongs_to_folder(db_session: Session) -> None:
    folder = Folder(name="Opponent Reports")
    db_session.add(folder)
    db_session.flush()

    doc = _make_document(folder_id=folder.id)
    db_session.add(doc)
    db_session.commit()
    db_session.refresh(doc)
    db_session.refresh(folder)

    assert doc.folder is not None
    assert doc.folder.id == folder.id
    assert doc.id in {d.id for d in folder.documents}


def test_document_stored_filename_is_unique(db_session: Session) -> None:
    db_session.add(_make_document(stored_filename="dup.pdf"))
    db_session.commit()

    db_session.add(_make_document(stored_filename="dup.pdf", original_filename="other.pdf"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
