"""Unit tests for upload validation helpers."""

from __future__ import annotations

import pytest

from app.services.validation import (
    UploadValidationError,
    get_extension,
    matches_signature,
    sanitize_filename,
    validate_upload,
)


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("report.txt", "report.txt"),
        ("../../etc/passwd.txt", "passwd.txt"),
        ("..\\..\\windows\\win.ini", "win.ini"),
        ("weird<>name?.md", "weird_name_.md"),
        ("", "untitled"),
        ("..", "untitled"),
        ("   ", "untitled"),
    ],
)
def test_sanitize_filename(raw: str, expected: str) -> None:
    assert sanitize_filename(raw) == expected


def test_sanitize_filename_truncates_long_names() -> None:
    long_name = ("a" * 300) + ".txt"
    result = sanitize_filename(long_name)
    assert len(result) <= 255
    assert result.endswith(".txt")


def test_get_extension_is_lowercased() -> None:
    assert get_extension("Report.PDF") == ".pdf"
    assert get_extension("notes") == ""


def test_matches_signature_pdf() -> None:
    assert matches_signature(".pdf", b"%PDF-1.7\n...") is True
    assert matches_signature(".pdf", b"not a pdf") is False


def test_matches_signature_docx() -> None:
    assert matches_signature(".docx", b"PK\x03\x04rest-of-zip") is True
    assert matches_signature(".docx", b"plain text, not a zip") is False


def test_matches_signature_text_like() -> None:
    assert matches_signature(".txt", "Hello, coach!".encode()) is True
    assert matches_signature(".md", b"\x00\x01\x02binary garbage") is False


def test_validate_upload_rejects_missing_filename() -> None:
    with pytest.raises(UploadValidationError):
        validate_upload(original_filename=None, content=b"data", max_size_bytes=1000)
    with pytest.raises(UploadValidationError):
        validate_upload(original_filename="   ", content=b"data", max_size_bytes=1000)


def test_validate_upload_rejects_bad_extension() -> None:
    with pytest.raises(UploadValidationError, match="Unsupported file type"):
        validate_upload(original_filename="a.exe", content=b"data", max_size_bytes=1000)


def test_validate_upload_rejects_empty_content() -> None:
    with pytest.raises(UploadValidationError, match="empty"):
        validate_upload(original_filename="a.txt", content=b"", max_size_bytes=1000)


def test_validate_upload_rejects_oversized_content() -> None:
    with pytest.raises(UploadValidationError, match="maximum allowed size"):
        validate_upload(original_filename="a.txt", content=b"12345", max_size_bytes=4)


def test_validate_upload_rejects_signature_mismatch() -> None:
    with pytest.raises(UploadValidationError, match="do not match"):
        validate_upload(
            original_filename="fake.pdf", content=b"not really a pdf", max_size_bytes=1000
        )


def test_validate_upload_accepts_valid_txt() -> None:
    extension, mime = validate_upload(
        original_filename="notes.txt", content=b"hello", max_size_bytes=1000
    )
    assert extension == ".txt"
    assert mime == "text/plain"
