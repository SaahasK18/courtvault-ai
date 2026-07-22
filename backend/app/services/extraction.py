"""Text extraction for uploaded documents.

Supports PDF (PyMuPDF), DOCX (python-docx), and plain-text / Markdown files.
Extraction failures raise ``ExtractionError`` with a safe, user-facing
message rather than silently returning empty text.
"""

from __future__ import annotations

import re
from pathlib import Path

import fitz
from docx import Document as DocxDocument

_EXCESSIVE_BLANK_LINES = re.compile(r"\n{3,}")
_TRAILING_WHITESPACE = re.compile(r"[ \t]+\n")

_PLAIN_TEXT_EXTENSIONS = {".txt", ".md"}


class ExtractionError(Exception):
    """Raised when meaningful text cannot be extracted from a document.

    The message is user-facing and safe to surface directly in an API
    response or ``processing_error`` column.
    """


def extract_text(extension: str, path: Path) -> str:
    """Extract and normalize text from a stored file. Raises ``ExtractionError``
    if the file cannot be read or contains no meaningful text (e.g. an
    image-only / scanned PDF).
    """
    if extension == ".pdf":
        raw = _extract_pdf(path)
    elif extension == ".docx":
        raw = _extract_docx(path)
    elif extension in _PLAIN_TEXT_EXTENSIONS:
        raw = _extract_plain_text(path)
    else:  # pragma: no cover - guarded upstream by upload validation
        raise ExtractionError(f"Unsupported extension for extraction: {extension}")

    normalized = normalize_text(raw)
    if not normalized.strip():
        raise ExtractionError(
            "No extractable text was found in this file. If it's a PDF, it may "
            "be a scanned image without a text layer."
        )
    return normalized


def normalize_text(text: str) -> str:
    """Normalize line endings and collapse excessive blank lines.

    Windows/Mac line endings are converted to ``\\n``. Runs of 3+ consecutive
    newlines (2+ blank lines) collapse to a single blank line, which removes
    obviously excessive whitespace while still preserving section/paragraph
    boundaries.
    """
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    normalized = _TRAILING_WHITESPACE.sub("\n", normalized)
    normalized = _EXCESSIVE_BLANK_LINES.sub("\n\n", normalized)
    return normalized.strip()


def truncate_for_ai(text: str, limit: int) -> str:
    """Bound extracted text before it is sent to any downstream AI call.

    The complete extracted text remains stored on the ``Document`` row;
    downstream AI processing (not yet implemented) should call this helper
    rather than passing the raw column value.
    """
    if limit <= 0 or len(text) <= limit:
        return text
    return text[:limit]


def _extract_pdf(path: Path) -> str:
    try:
        pdf = fitz.open(str(path))
    except Exception as exc:
        raise ExtractionError(
            "Unable to read this PDF file. It may be corrupted."
        ) from exc

    try:
        pages = [page.get_text("text") for page in pdf]
    finally:
        pdf.close()

    return "\n\n".join(pages)


def _extract_docx(path: Path) -> str:
    try:
        docx_doc = DocxDocument(str(path))
    except Exception as exc:
        raise ExtractionError(
            "Unable to read this DOCX file. It may be corrupted."
        ) from exc

    parts: list[str] = [p.text for p in docx_doc.paragraphs if p.text.strip()]
    for table in docx_doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                parts.append(" | ".join(cells))

    return "\n\n".join(parts)


def _extract_plain_text(path: Path) -> str:
    try:
        raw_bytes = path.read_bytes()
    except OSError as exc:
        raise ExtractionError("Unable to read this file.") from exc

    try:
        return raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        return raw_bytes.decode("utf-8", errors="replace")
