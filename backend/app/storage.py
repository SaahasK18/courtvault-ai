"""Filesystem storage bootstrap for uploads and generated artifacts."""

from __future__ import annotations

from pathlib import Path

from app.config import Settings


def ensure_storage_dirs(settings: Settings) -> tuple[Path, Path]:
    """Create the upload and generated directories if they don't exist.

    Returns the resolved (upload_dir, generated_dir) pair.
    """
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    settings.generated_dir.mkdir(parents=True, exist_ok=True)
    return settings.upload_dir, settings.generated_dir
