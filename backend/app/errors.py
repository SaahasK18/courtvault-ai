"""Application error types and FastAPI exception handlers.

Every error the API returns uses one consistent envelope::

    {
      "error": {
        "code": "DOCUMENT_NOT_FOUND",
        "message": "Document not found",
        "details": null
      }
    }

Handlers here guarantee that stack traces, database internals, and API
credentials never reach the client.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)


class AppError(Exception):
    """Base class for domain errors that map to a consistent API response.

    Subclasses set ``status_code``/``code``/``message`` defaults; instances may
    override any of them plus attach non-sensitive ``details``.
    """

    status_code: int = 500
    code: str = "INTERNAL_ERROR"
    message: str = "An unexpected error occurred."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        status_code: int | None = None,
        details: Any = None,
    ) -> None:
        if message is not None:
            self.message = message
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code
        self.details = details
        super().__init__(self.message)


class NotFoundError(AppError):
    status_code = 404
    code = "NOT_FOUND"
    message = "Resource not found."


class ConflictError(AppError):
    status_code = 409
    code = "CONFLICT"
    message = "The request conflicts with the current state."


class BadRequestError(AppError):
    status_code = 400
    code = "BAD_REQUEST"
    message = "The request was invalid."


# --- Domain-specific factory helpers (stable error codes) -----------------


def document_not_found() -> NotFoundError:
    return NotFoundError("Document not found", code="DOCUMENT_NOT_FOUND")


def document_file_missing() -> NotFoundError:
    return NotFoundError(
        "The stored file for this document is no longer available",
        code="DOCUMENT_FILE_MISSING",
    )


def folder_not_found() -> NotFoundError:
    return NotFoundError("Folder not found", code="FOLDER_NOT_FOUND")


def invalid_folder_reference() -> BadRequestError:
    return BadRequestError(
        "folder_id does not refer to an existing folder",
        code="INVALID_FOLDER_REFERENCE",
    )


def ai_request_failed() -> AppError:
    return AppError(
        "The AI service could not answer this question right now. Please try again.",
        code="AI_REQUEST_FAILED",
        status_code=502,
    )


def rate_limited() -> AppError:
    return AppError(
        "Too many questions in a short time. Please wait a moment and try again.",
        code="RATE_LIMITED",
        status_code=429,
    )


# --- Response construction + handler registration -------------------------

_STATUS_CODE_MAP: dict[int, str] = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    413: "PAYLOAD_TOO_LARGE",
    415: "UNSUPPORTED_MEDIA_TYPE",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    500: "INTERNAL_ERROR",
    501: "NOT_IMPLEMENTED",
    503: "SERVICE_UNAVAILABLE",
}


def _envelope(code: str, message: str, details: Any = None) -> dict[str, Any]:
    return {"error": {"code": code, "message": message, "details": details}}


def register_exception_handlers(app: FastAPI) -> None:
    """Attach handlers that render every error in the shared envelope."""

    @app.exception_handler(AppError)
    async def _handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_envelope(exc.code, exc.message, exc.details),
        )

    @app.exception_handler(RequestValidationError)
    async def _handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        # Only surface loc/msg/type; never echo raw input or internal context.
        details = [
            {"loc": list(err.get("loc", [])), "msg": err.get("msg"), "type": err.get("type")}
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content=_envelope("VALIDATION_ERROR", "Request validation failed", details),
        )

    @app.exception_handler(StarletteHTTPException)
    async def _handle_http_exception(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        code = _STATUS_CODE_MAP.get(exc.status_code, "HTTP_ERROR")
        message = exc.detail if isinstance(exc.detail, str) else "Request failed"
        return JSONResponse(
            status_code=exc.status_code,
            content=_envelope(code, message),
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(Exception)
    async def _handle_unexpected(_request: Request, exc: Exception) -> JSONResponse:
        # Log the full detail server-side; return nothing sensitive to clients.
        logger.exception("Unhandled application error: %s", type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content=_envelope("INTERNAL_ERROR", "An unexpected error occurred."),
        )
