"""Unit tests for text extraction and normalization."""

from __future__ import annotations

from pathlib import Path

import pytest
from docx import Document as DocxDocument

from app.services.extraction import ExtractionError, extract_text, normalize_text, truncate_for_ai


def test_normalize_text_converts_line_endings() -> None:
    assert normalize_text("a\r\nb\rc\n") == "a\nb\nc"


def test_normalize_text_collapses_excessive_blank_lines() -> None:
    text = "Section one.\n\n\n\n\nSection two."
    normalized = normalize_text(text)
    assert normalized == "Section one.\n\nSection two."
    # Meaningful single blank-line boundaries are preserved.
    assert normalize_text("A\n\nB") == "A\n\nB"


def test_truncate_for_ai_respects_limit() -> None:
    text = "x" * 100
    assert truncate_for_ai(text, 10) == "x" * 10
    assert truncate_for_ai(text, 1000) == text
    assert truncate_for_ai(text, 0) == text  # non-positive limit disables truncation


def test_extract_text_txt(tmp_path: Path) -> None:
    path = tmp_path / "notes.txt"
    path.write_text("Line one.\r\n\r\n\r\nLine two.", encoding="utf-8")

    result = extract_text(".txt", path)
    assert "Line one." in result
    assert "Line two." in result


def test_extract_text_md(tmp_path: Path) -> None:
    path = tmp_path / "plan.md"
    path.write_text("# Heading\n\nBody paragraph.", encoding="utf-8")

    result = extract_text(".md", path)
    assert result.startswith("# Heading")


def test_extract_text_txt_empty_file_raises(tmp_path: Path) -> None:
    path = tmp_path / "blank.txt"
    path.write_text("   \n\n  ", encoding="utf-8")

    with pytest.raises(ExtractionError):
        extract_text(".txt", path)


def test_extract_text_docx(tmp_path: Path) -> None:
    path = tmp_path / "report.docx"
    docx_doc = DocxDocument()
    docx_doc.add_paragraph("Opponent tends to run pick and roll.")
    docx_doc.add_paragraph("Second paragraph with more detail.")
    docx_doc.save(str(path))

    result = extract_text(".docx", path)
    assert "pick and roll" in result
    assert "Second paragraph" in result


def test_extract_text_docx_corrupt_file_raises(tmp_path: Path) -> None:
    path = tmp_path / "corrupt.docx"
    path.write_bytes(b"PK\x03\x04not-a-real-docx")

    with pytest.raises(ExtractionError):
        extract_text(".docx", path)


def test_extract_text_pdf_without_text_layer_raises(tmp_path: Path) -> None:
    path = tmp_path / "scan.pdf"
    path.write_bytes(
        b"%PDF-1.4\n"
        b"1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
        b"2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n"
        b"trailer<</Root 1 0 R>>\n"
        b"%%EOF"
    )

    with pytest.raises(ExtractionError, match="(?i)no extractable text"):
        extract_text(".pdf", path)


def test_extract_text_pdf_with_real_text(tmp_path: Path) -> None:
    import fitz

    path = tmp_path / "report.pdf"
    pdf = fitz.open()
    page = pdf.new_page()
    page.insert_text((72, 72), "Scouting report: transition defense.")
    pdf.save(str(path))
    pdf.close()

    result = extract_text(".pdf", path)
    assert "transition defense" in result
