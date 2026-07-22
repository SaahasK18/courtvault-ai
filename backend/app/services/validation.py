"""Upload validation: extension/MIME allow-list, size limits, signatures, filenames.

All error messages raised here are safe to return directly to API clients —
they never include server paths, stack traces, or other internal detail.
"""

from __future__ import annotations

import re
from pathlib import Path

ALLOWED_EXTENSIONS: dict[str, str] = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
    ".md": "text/markdown",
}


class UploadValidationError(Exception):
    """Raised when an uploaded file fails validation.

    The message is user-facing and safe to return as-is in an API response.
    """


_UNSAFE_CHARS = re.compile(r"[^A-Za-z0-9 ._-]")
_REPEAT_UNDERSCORE = re.compile(r"_+")
_MAX_FILENAME_LENGTH = 255


def sanitize_filename(filename: str | None) -> str:
    """Produce a safe, display-ready filename.

    Strips directory components (blocking path traversal via ``../``), drops
    characters outside a conservative allow-list, and bounds the length. The
    result is for display and the ``original_filename`` column only — it is
    NEVER used to name the file on disk.
    """
    candidate = (filename or "").replace("\\", "/")
    name = Path(candidate).name.strip()
    if not name or name in {".", ".."}:
        return "untitled"

    name = _UNSAFE_CHARS.sub("_", name)
    name = _REPEAT_UNDERSCORE.sub("_", name).strip("_. ") or "untitled"

    if len(name) > _MAX_FILENAME_LENGTH:
        stem, dot, ext = name.rpartition(".")
        if dot:
            keep_len = max(_MAX_FILENAME_LENGTH - len(ext) - 1, 1)
            name = f"{stem[:keep_len]}.{ext}"
        else:
            name = name[:_MAX_FILENAME_LENGTH]
    return name


def get_extension(filename: str) -> str:
    """Return the lowercased extension (including the leading dot)."""
    return Path(filename).suffix.lower()


def looks_like_text(content: bytes, sample_size: int = 8192) -> bool:
    """Heuristic check that content is text-like (used for .txt / .md signatures)."""
    sample = content[:sample_size]
    if not sample:
        return False
    if b"\x00" in sample:
        return False
    try:
        sample.decode("utf-8")
        return True
    except UnicodeDecodeError:
        pass
    printable = sum(1 for b in sample if b in (9, 10, 13) or 32 <= b <= 126 or b >= 160)
    return (printable / len(sample)) > 0.85


def matches_signature(extension: str, content: bytes) -> bool:
    """Check the file's actual bytes against what its extension claims to be.

    This is a practical, not exhaustive, check: it catches mislabeled or
    corrupted uploads without requiring a full format parse.
    """
    if extension == ".pdf":
        return content.startswith(b"%PDF-")
    if extension == ".docx":
        # DOCX is a ZIP (OOXML) container; a full local-file-header signature.
        return content.startswith(b"PK\x03\x04")
    if extension in (".txt", ".md"):
        return looks_like_text(content)
    return False


def validate_upload(
    *,
    original_filename: str | None,
    content: bytes,
    max_size_bytes: int,
) -> tuple[str, str]:
    """Validate an uploaded file's extension, size, and signature.

    Returns ``(extension, mime_type)`` on success. Raises
    ``UploadValidationError`` with a user-safe message on failure.
    """
    if not original_filename or not original_filename.strip():
        raise UploadValidationError("A filename is required.")

    extension = get_extension(original_filename)
    if extension not in ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise UploadValidationError(
            f"Unsupported file type '{extension or 'unknown'}'. Allowed types: {allowed}."
        )

    if len(content) == 0:
        raise UploadValidationError("The uploaded file is empty.")

    if len(content) > max_size_bytes:
        max_mb = max_size_bytes / (1024 * 1024)
        raise UploadValidationError(
            f"The file exceeds the maximum allowed size of {max_mb:.1f} MB."
        )

    if not matches_signature(extension, content):
        raise UploadValidationError(
            "The file's contents do not match its extension. It may be corrupted "
            "or mislabeled."
        )

    return extension, ALLOWED_EXTENSIONS[extension]
