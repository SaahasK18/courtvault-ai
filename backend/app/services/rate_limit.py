"""A minimal in-process sliding-window rate limiter.

Deliberately simple and suitable only for a single-process prototype: all
state lives in memory and is not shared across workers or hosts. It exists to
bound accidental or abusive bursts against the AI-backed "ask" endpoint without
introducing external infrastructure (Redis, etc.).
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Annotated

from fastapi import Depends, Request

from app.config import Settings, get_settings
from app.errors import rate_limited


class SlidingWindowRateLimiter:
    """Thread-safe sliding-window counter keyed by an arbitrary string."""

    def __init__(self) -> None:
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(
        self,
        key: str,
        max_events: int,
        window_seconds: float,
        *,
        now: float | None = None,
    ) -> bool:
        """Record an event for ``key`` and report whether it is within the limit.

        Returns ``False`` (and records nothing) once ``max_events`` have already
        occurred inside the trailing ``window_seconds``.
        """
        if max_events <= 0:
            return False
        moment = time.monotonic() if now is None else now
        cutoff = moment - window_seconds
        with self._lock:
            events = self._events[key]
            while events and events[0] <= cutoff:
                events.popleft()
            if len(events) >= max_events:
                return False
            events.append(moment)
            return True

    def reset(self) -> None:
        """Drop all recorded events (used between tests)."""
        with self._lock:
            self._events.clear()


# Process-global limiter for the "ask this document" endpoint.
ask_rate_limiter = SlidingWindowRateLimiter()


def enforce_ask_rate_limit(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    """FastAPI dependency that rate-limits the ask endpoint per client host."""
    key = request.client.host if request.client else "anonymous"
    if not ask_rate_limiter.allow(
        key,
        settings.ask_rate_limit_max,
        settings.ask_rate_limit_window_seconds,
    ):
        raise rate_limited()
