"""Tests for the health endpoint."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_health_returns_ok(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["env"] == "test"
    assert set(payload.keys()) == {"status", "app", "env", "version"}


def test_health_does_not_leak_secrets(client: TestClient) -> None:
    """The health payload must never surface configuration secrets."""
    body = client.get("/api/health").text.lower()

    for banned in ("openai", "api_key", "sk-", "database_url"):
        assert banned not in body
