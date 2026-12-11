"""Sentry error monitoring (API + workers). Errors only — no performance tracing."""

from __future__ import annotations

import re
from typing import Any

import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from sentry_sdk.types import Event, Hint

from app.core.config import get_settings

_SENSITIVE_KEY = re.compile(
    r"(password|secret|token|api[_-]?key|authorization|cookie|dsn|database_url|redis_url|credential)",
    re.I,
)


def _scrub_mapping(data: dict[str, Any] | None) -> dict[str, Any] | None:
    if not data:
        return data
    cleaned: dict[str, Any] = {}
    for key, value in data.items():
        if _SENSITIVE_KEY.search(str(key)):
            cleaned[key] = "[Filtered]"
        elif isinstance(value, dict):
            cleaned[key] = _scrub_mapping(value)
        else:
            cleaned[key] = value
    return cleaned


def _before_send(event: Event, hint: Hint) -> Event | None:
    """Drop PII/credentials from events before upload."""
    del hint  # unused; kept for Sentry callback signature

    if "request" in event and isinstance(event["request"], dict):
        request = event["request"]
        headers = request.get("headers")
        if isinstance(headers, dict):
            request["headers"] = {
                k: ("[Filtered]" if _SENSITIVE_KEY.search(k) else v)
                for k, v in headers.items()
            }
        if "cookies" in request:
            request["cookies"] = "[Filtered]"
        if "data" in request and isinstance(request["data"], dict):
            request["data"] = _scrub_mapping(request["data"])

    if "extra" in event and isinstance(event["extra"], dict):
        event["extra"] = _scrub_mapping(event["extra"])

    if "contexts" in event and isinstance(event["contexts"], dict):
        event["contexts"] = _scrub_mapping(event["contexts"])  # type: ignore[assignment]

    return event


def init_sentry(*, component: str) -> bool:
    """Initialize Sentry for this process. Returns True if enabled."""
    settings = get_settings()
    if not settings.sentry_dsn:
        return False

    integrations = []
    if component == "api":
        # Capture request errors; keep middleware spans off (errors-only posture).
        integrations = [
            StarletteIntegration(middleware_spans=False),
            FastApiIntegration(middleware_spans=False),
        ]

    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.app_env,
        integrations=integrations,
        traces_sample_rate=0.0,
        profile_session_sample_rate=0.0,
        max_request_body_size="never",
        # SDK 3.x replacement for send_default_pii=False
        data_collection={
            "user_info": False,
            "http_bodies": [],
            "graphql": {"document": False, "variables": False},
            "gen_ai": {"inputs": False, "outputs": False},
            "mcp": {"inputs": False, "outputs": False},
            "database_query_data": False,
            "queues": False,
            "stack_frame_variables": {"mode": "denylist"},
            "http_headers": {
                "request": {
                    "mode": "denylist",
                    "terms": [
                        "forwarded",
                        "-ip",
                        "remote-",
                        "via",
                        "-user",
                        "auth",
                        "token",
                        "cookie",
                        "key",
                        "secret",
                        "password",
                    ],
                },
            },
            "cookies": {"mode": "allowlist", "terms": []},
            "url_query_params": {
                "mode": "denylist",
                "terms": [
                    "forwarded",
                    "-ip",
                    "remote-",
                    "via",
                    "-user",
                    "auth",
                    "token",
                    "key",
                    "secret",
                    "password",
                ],
            },
        },
        before_send=_before_send,
    )
    sentry_sdk.set_tag("component", component)
    sentry_sdk.set_tag("app", settings.app_name)
    return True


def sentry_enabled() -> bool:
    return bool(get_settings().sentry_dsn) and sentry_sdk.is_initialized()


def capture_test_event(message: str = "Sentry connection test — AI Tools Directory") -> str | None:
    """Send a non-error test message. Returns event id or None."""
    if not sentry_sdk.is_initialized():
        return None
    event_id = sentry_sdk.capture_message(message, level="info")
    sentry_sdk.flush(timeout=5.0)
    return event_id
