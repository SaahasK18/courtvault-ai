"""Configuration and startup tests for the OpenAI integration.

These assert the fail-fast behavior of the ``Settings`` model validator and that
the application boots with the deterministic offline fallback when AI is
disabled and no key is present. No network calls are made.
"""

from __future__ import annotations

import pydantic
import pytest
from fastapi.testclient import TestClient

from app.config import Settings


def _build(**overrides: object) -> Settings:
    # ``_env_file=None`` isolates the test from any local ``.env`` file so the
    # validator sees exactly the values under test.
    return Settings(_env_file=None, **overrides)  # type: ignore[arg-type]


def test_ai_enabled_without_key_fails_fast_with_safe_message() -> None:
    with pytest.raises(pydantic.ValidationError) as exc_info:
        _build(ai_enabled=True, openai_api_key=None)

    message = str(exc_info.value)
    # The error is actionable and names the two relevant settings...
    assert "OPENAI_API_KEY" in message
    assert "AI_ENABLED" in message
    # ...and never contains a secret value or key-like token.
    assert "sk-" not in message


def test_ai_enabled_with_empty_string_key_also_fails_fast() -> None:
    with pytest.raises(pydantic.ValidationError):
        _build(ai_enabled=True, openai_api_key="")


def test_ai_disabled_without_key_is_valid() -> None:
    settings = _build(ai_enabled=False, openai_api_key=None)
    assert settings.ai_enabled is False
    assert settings.openai_api_key is None


def test_ai_enabled_with_key_is_valid() -> None:
    settings = _build(ai_enabled=True, openai_api_key="sk-test-not-real")
    assert settings.ai_enabled is True
    assert settings.openai_api_key == "sk-test-not-real"


def test_app_starts_and_serves_with_ai_disabled_and_no_key(client: TestClient) -> None:
    """The ``client`` fixture boots the app under AI_ENABLED=false with an empty
    key (see conftest). A healthy response proves startup does not require a key.
    """
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
