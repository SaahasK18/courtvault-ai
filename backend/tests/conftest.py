"""Pytest fixtures.

Configures an isolated SQLite database and temp storage directories BEFORE
the application modules import. This prevents tests from touching the
developer's local ``storage/courtvault.db`` or ``.env`` values.
"""

from __future__ import annotations

import os
import tempfile
from collections.abc import Iterator
from pathlib import Path

import pytest

# --- 1. Configure environment BEFORE any app.* imports ---------------------

_TMP_ROOT = Path(tempfile.mkdtemp(prefix="courtvault-tests-"))
_DB_PATH = _TMP_ROOT / "test.db"

os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_DB_PATH}"
os.environ["UPLOAD_DIR"] = str(_TMP_ROOT / "uploads")
os.environ["GENERATED_DIR"] = str(_TMP_ROOT / "generated")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")
# AI is disabled by default in tests so non-mocked uploads use the deterministic
# offline fallback. AI-specific tests inject a mocked OpenAI service instead of
# relying on this flag, and never make real network calls.
os.environ["AI_ENABLED"] = "false"
os.environ.setdefault("OPENAI_API_KEY", "")

# --- 2. Import app modules now that env is in place ------------------------

from app.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.database import Base, SessionLocal, engine  # noqa: E402
from app import models as _models  # noqa: E402, F401 - registers tables


@pytest.fixture(autouse=True)
def _fresh_schema() -> Iterator[None]:
    """Drop and recreate all tables around each test for isolation."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def db_session() -> Iterator["SessionLocal"]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.rollback()
        session.close()


@pytest.fixture()
def client():
    """FastAPI test client. Uses the same engine as ``db_session``."""
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
