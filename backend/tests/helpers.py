"""Shared test doubles for mocking the OpenAI SDK.

Automated tests must never call the real OpenAI API. Every test that exercises
``OpenAIService`` injects a ``FakeOpenAIClient`` instead of a real
``AsyncOpenAI`` client. The fake faithfully mimics ``client.responses.parse``:

- a JSON ``str`` is validated into the requested ``text_format`` Pydantic model
  exactly like the real structured-output path — and, just like the real SDK,
  a malformed or schema-invalid string raises ``pydantic.ValidationError``
  *from inside* ``parse`` (the SDK calls ``model_validate_json`` internally);
- a ``Refusal`` yields a response whose only output is a ``refusal`` content
  item with ``output_parsed=None`` (matching how refusals actually surface);
- an ``EmptyOutput`` yields a response with no output and ``output_parsed=None``;
- an ``Exception`` instance is raised (transport/API errors).
"""

from __future__ import annotations

import json
from typing import Any

import httpx
import openai
from pydantic import BaseModel


def fake_request() -> httpx.Request:
    return httpx.Request("POST", "https://api.openai.com/v1/responses")


def fake_response(status_code: int) -> httpx.Response:
    return httpx.Response(
        status_code,
        request=fake_request(),
        json={"error": {"type": "error", "message": "boom"}},
    )


def auth_error() -> openai.AuthenticationError:
    return openai.AuthenticationError(
        "invalid api key", response=fake_response(401), body=None
    )


def bad_request_error() -> openai.BadRequestError:
    return openai.BadRequestError("invalid request", response=fake_response(400), body=None)


def permission_denied_error() -> openai.PermissionDeniedError:
    return openai.PermissionDeniedError(
        "permission denied", response=fake_response(403), body=None
    )


def rate_limit_error() -> openai.RateLimitError:
    return openai.RateLimitError("rate limited", response=fake_response(429), body=None)


def internal_server_error() -> openai.InternalServerError:
    return openai.InternalServerError(
        "internal error", response=fake_response(500), body=None
    )


def timeout_error() -> openai.APITimeoutError:
    return openai.APITimeoutError(request=fake_request())


def connection_error() -> openai.APIConnectionError:
    return openai.APIConnectionError(request=fake_request())


def valid_ai_json(**overrides: Any) -> str:
    """A syntactically and schematically valid AI analysis payload."""
    payload = {
        "summary": "The opponent runs a high pick-and-roll offense with heavy ball screens.",
        "markdown": "# Scouting Report\n\n## Offense\n\nHeavy pick-and-roll usage.",
        "category": "scouting_report",
        "tags": ["pick-and-roll", "ball-screens"],
        "entities": {
            "players": ["J. Smith"],
            "teams": ["Riverside Hawks"],
            "coaches": ["Coach Lee"],
            "competitions": ["Regional Semifinal"],
            "basketball_concepts": ["pick-and-roll", "drop coverage"],
        },
        "key_takeaways": ["Switch on-ball screens", "Deny the roll man"],
    }
    payload.update(overrides)
    return json.dumps(payload)


def valid_ask_json(**overrides: Any) -> str:
    """A syntactically and schematically valid document Q&A payload."""
    payload: dict[str, Any] = {
        "supported": True,
        "answer": "They defend the pick-and-roll with drop coverage, keeping the big near the rim.",
        "excerpts": [
            "The center sits in drop coverage on ball screens.",
            "Guards go under on non-shooters.",
        ],
    }
    payload.update(overrides)
    return json.dumps(payload)


class Refusal:
    """Scripted item: the model explicitly refuses to answer."""

    def __init__(self, message: str = "I'm sorry, but I can't help with that.") -> None:
        self.message = message


class EmptyOutput:
    """Scripted item: an empty/blank response with no parseable output."""


class _FakeContent:
    def __init__(self, *, type: str, parsed: Any = None, refusal: str = "") -> None:
        self.type = type
        self.parsed = parsed
        self.refusal = refusal
        self.text = ""


class _FakeMessage:
    def __init__(self, content: list[_FakeContent]) -> None:
        self.type = "message"
        self.content = content


class _FakeParsedResponse:
    """Stands in for the object returned by ``responses.parse``.

    Exposes the two attributes the service reads: ``output`` (scanned for a
    refusal content item) and ``output_parsed`` (the validated model or None).
    """

    def __init__(
        self, *, output: list[_FakeMessage], output_parsed: BaseModel | None
    ) -> None:
        self.output = output
        self.output_parsed = output_parsed


class _FakeResponsesResource:
    """Stands in for ``AsyncOpenAI().responses``.

    ``script`` is consumed in order by successive ``parse()`` calls.
    """

    def __init__(self, script: list[Any]) -> None:
        self._script = list(script)
        self.calls: list[dict[str, Any]] = []

    async def parse(self, **kwargs: Any) -> _FakeParsedResponse:
        self.calls.append(kwargs)
        if not self._script:
            raise AssertionError("FakeOpenAIClient script exhausted — unexpected extra call")
        item = self._script.pop(0)

        if isinstance(item, Exception):
            raise item
        if isinstance(item, Refusal):
            content = _FakeContent(type="refusal", refusal=item.message)
            return _FakeParsedResponse(output=[_FakeMessage([content])], output_parsed=None)
        if isinstance(item, EmptyOutput):
            return _FakeParsedResponse(output=[], output_parsed=None)

        # A JSON string: validate exactly like the real SDK. Malformed or
        # schema-invalid payloads raise ValidationError from inside parse().
        text_format: type[BaseModel] = kwargs["text_format"]
        parsed = text_format.model_validate_json(item)
        content = _FakeContent(type="output_text", parsed=parsed)
        return _FakeParsedResponse(output=[_FakeMessage([content])], output_parsed=parsed)


class FakeOpenAIClient:
    """Drop-in stand-in for ``AsyncOpenAI`` used in every AI-related test."""

    def __init__(self, script: list[Any]) -> None:
        self.responses = _FakeResponsesResource(script)
