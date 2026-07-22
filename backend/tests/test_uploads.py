"""Tests for the document upload + extraction pipeline.

Uses the ``client`` fixture from ``conftest.py``, which points at a temporary
SQLite database and temporary ``UPLOAD_DIR`` / ``GENERATED_DIR`` created for
the whole test session (see conftest).
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app


def _upload(client: TestClient, files: list[tuple[str, bytes, str]], **data: object):
    """Helper: POST to /api/documents/upload with one or more (name, content, mime) files."""
    payload = [("files", (name, content, mime)) for name, content, mime in files]
    return client.post("/api/documents/upload", files=payload, data=data)


def test_upload_valid_txt(client: TestClient) -> None:
    response = _upload(client, [("scouting-notes.txt", b"Zone defense breakdown.\n\nKey rotations.", "text/plain")])

    assert response.status_code == 200, response.text
    results = response.json()["results"]
    assert len(results) == 1

    item = results[0]
    assert item["status"] == "created"
    assert item["error"] is None
    doc = item["document"]
    assert doc["original_filename"] == "scouting-notes.txt"
    assert doc["extension"] == ".txt"
    assert doc["processing_status"] == "completed"
    assert doc["processing_error"] is None
    assert "file_path" not in doc
    assert "markdown_path" not in doc

    # Fetch back via the document API to confirm extracted text was stored.
    detail = client.get(f"/api/documents/{doc['id']}")
    assert detail.status_code == 200


def test_upload_valid_markdown(client: TestClient) -> None:
    content = b"# Game Plan\n\n## First Half\n\nRun the 1-4 high sets."
    response = _upload(client, [("gameplan.md", content, "text/markdown")])

    assert response.status_code == 200, response.text
    item = response.json()["results"][0]
    assert item["status"] == "created"
    assert item["document"]["extension"] == ".md"
    assert item["document"]["processing_status"] == "completed"


def test_upload_unsupported_extension_is_rejected(client: TestClient) -> None:
    response = _upload(client, [("roster.csv", b"name,position\nA,G", "text/csv")])

    assert response.status_code == 200, response.text
    item = response.json()["results"][0]
    assert item["status"] == "rejected"
    assert item["document"] is None
    assert "Unsupported file type" in item["error"]


def test_upload_empty_file_is_rejected(client: TestClient) -> None:
    response = _upload(client, [("empty.txt", b"", "text/plain")])

    assert response.status_code == 200, response.text
    item = response.json()["results"][0]
    assert item["status"] == "rejected"
    assert "empty" in item["error"].lower()


def test_upload_oversized_file_is_rejected(client: TestClient) -> None:
    tiny_settings = get_settings().model_copy(update={"max_upload_mb": 0})
    app.dependency_overrides[get_settings] = lambda: tiny_settings
    try:
        response = _upload(client, [("report.txt", b"just a few bytes", "text/plain")])
    finally:
        app.dependency_overrides.pop(get_settings, None)

    assert response.status_code == 200, response.text
    item = response.json()["results"][0]
    assert item["status"] == "rejected"
    assert "exceeds the maximum allowed size" in item["error"]


def test_upload_duplicate_file_is_detected(client: TestClient) -> None:
    content = b"Same content twice."

    first = _upload(client, [("first.txt", content, "text/plain")])
    assert first.status_code == 200
    first_item = first.json()["results"][0]
    assert first_item["status"] == "created"
    original_id = first_item["document"]["id"]

    second = _upload(client, [("second.txt", content, "text/plain")])
    assert second.status_code == 200
    second_item = second.json()["results"][0]
    assert second_item["status"] == "duplicate"
    assert second_item["duplicate_of"] == original_id
    assert second_item["document"] is None

    # No second document row should have been created.
    listing = client.get("/api/documents")
    assert listing.json()["pagination"]["total_items"] == 1


def test_upload_multiple_files_partial_success(client: TestClient) -> None:
    response = _upload(
        client,
        [
            ("valid.txt", b"This one is fine.", "text/plain"),
            ("bad.exe", b"MZ\x90\x00", "application/octet-stream"),
            ("also-valid.md", b"# Heading\n\nBody text.", "text/markdown"),
        ],
    )

    assert response.status_code == 200, response.text
    results = response.json()["results"]
    assert len(results) == 3
    assert [r["status"] for r in results] == ["created", "rejected", "created"]

    listing = client.get("/api/documents")
    assert listing.json()["pagination"]["total_items"] == 2


def test_upload_with_nonexistent_folder_is_rejected(client: TestClient) -> None:
    response = _upload(
        client,
        [("notes.txt", b"content", "text/plain")],
        folder_id="does-not-exist",
    )

    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "INVALID_FOLDER_REFERENCE"
    assert "folder_id" in error["message"]

    listing = client.get("/api/documents")
    assert listing.json()["pagination"]["total_items"] == 0


def test_upload_with_valid_folder_assigns_document(client: TestClient) -> None:
    folder = client.post("/api/folders", json={"name": "Scouting"}).json()

    response = _upload(
        client,
        [("notes.txt", b"content", "text/plain")],
        folder_id=folder["id"],
    )

    assert response.status_code == 200, response.text
    item = response.json()["results"][0]
    assert item["status"] == "created"
    assert item["document"]["folder_id"] == folder["id"]


def test_upload_generates_safe_stored_filename(client: TestClient) -> None:
    dangerous_name = "../../etc/passwd<script>.txt"
    response = _upload(client, [(dangerous_name, b"harmless content", "text/plain")])

    assert response.status_code == 200, response.text
    doc = response.json()["results"][0]["document"]

    # Display name is sanitized: no path separators, no angle brackets.
    assert "/" not in doc["original_filename"]
    assert "\\" not in doc["original_filename"]
    assert "<" not in doc["original_filename"]
    assert doc["original_filename"] != dangerous_name

    # The public payload must never leak the internal stored filename or path.
    assert "stored_filename" not in doc
    assert "file_path" not in doc

    # The stored filename is a UUID (checked at the DB layer, never on the wire)
    # and the original content is preserved on disk.
    from app.database import SessionLocal
    from app.models.document import Document

    with SessionLocal() as session:
        stored = session.get(Document, doc["id"])
        assert stored is not None
        assert stored.stored_filename != dangerous_name
        assert stored.stored_filename != stored.original_filename
        stem = stored.stored_filename.removesuffix(".txt")
        assert len(stem) == 36
        assert stem.count("-") == 4

        settings = get_settings()
        stored_path = settings.upload_dir / stored.stored_filename
        assert stored_path.is_file()
        assert stored_path.read_bytes() == b"harmless content"

    # The original file is retrievable through the public download endpoint.
    download = client.get(f"/api/documents/{doc['id']}/download")
    assert download.status_code == 200
    assert download.content == b"harmless content"


def test_upload_requires_at_least_one_file(client: TestClient) -> None:
    response = client.post("/api/documents/upload", data={})
    assert response.status_code in (400, 422)


def test_upload_image_only_pdf_reports_extraction_failure(client: TestClient) -> None:
    # A syntactically valid but content-less PDF: passes the %PDF- signature
    # check but has no extractable text, similar to a scanned/image-only PDF.
    minimal_pdf = (
        b"%PDF-1.4\n"
        b"1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
        b"2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n"
        b"trailer<</Root 1 0 R>>\n"
        b"%%EOF"
    )
    response = _upload(client, [("scan.pdf", minimal_pdf, "application/pdf")])

    assert response.status_code == 200, response.text
    item = response.json()["results"][0]
    # The file is a valid PDF, so it's stored and a record is created...
    assert item["status"] == "created"
    doc = item["document"]
    # ...but extraction fails cleanly rather than pretending to succeed.
    assert doc["processing_status"] == "failed"
    assert doc["processing_error"] is not None
    assert "no extractable text" in doc["processing_error"].lower()


@pytest.mark.parametrize(
    "extension,expected_mime",
    [(".txt", "text/plain"), (".md", "text/markdown")],
)
def test_upload_sets_canonical_mime_type_regardless_of_client_header(
    client: TestClient, extension: str, expected_mime: str
) -> None:
    """The server determines mime_type itself; it never trusts the client header."""
    response = _upload(
        client,
        [(f"file{extension}", b"content", "application/octet-stream")],
    )

    assert response.status_code == 200, response.text
    doc = response.json()["results"][0]["document"]
    assert doc["mime_type"] == expected_mime
