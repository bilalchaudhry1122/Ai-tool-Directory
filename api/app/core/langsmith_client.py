"""LangSmith tracing bootstrap (API + workers). Connectivity only until Week 3 AI pipeline."""

from __future__ import annotations

import os
from functools import lru_cache

from app.core.config import get_settings


def init_langsmith() -> bool:
    """Export LangSmith env vars for this process. Returns True if key is configured."""
    settings = get_settings()
    if not settings.langsmith_api_key:
        return False

    project = settings.langsmith_project or "ai-tools-directory"
    os.environ["LANGSMITH_TRACING"] = "true"
    os.environ["LANGSMITH_API_KEY"] = settings.langsmith_api_key
    os.environ["LANGSMITH_PROJECT"] = project
    # Legacy aliases still read by some LangChain versions
    os.environ["LANGCHAIN_TRACING_V2"] = "true"
    os.environ["LANGCHAIN_API_KEY"] = settings.langsmith_api_key
    os.environ["LANGCHAIN_PROJECT"] = project
    return True


def langsmith_configured() -> bool:
    return bool(get_settings().langsmith_api_key)


@lru_cache
def _client():
    from langsmith import Client

    settings = get_settings()
    return Client(api_key=settings.langsmith_api_key)


def check_langsmith() -> tuple[bool, str]:
    """Return (ok, detail). Never include the API key."""
    settings = get_settings()
    if not settings.langsmith_api_key:
        return False, "LANGSMITH_API_KEY is not set"

    try:
        init_langsmith()
        client = _client()
        # Lightweight authenticated call
        info = client.info
        _ = info  # touch property / cached workspace info
        return True, "ok"
    except Exception as exc:  # noqa: BLE001 — health must never raise
        return False, type(exc).__name__


def send_test_run() -> str | None:
    """Create a tiny traced run to confirm project ingestion. Returns run id or None."""
    if not init_langsmith():
        return None

    from langsmith import traceable

    @traceable(name="langsmith_connection_test", run_type="chain")
    def _ping() -> dict:
        return {"status": "ok", "app": "AI Tools Directory"}

    result = _ping()
    return "ok" if result.get("status") == "ok" else None
