"""Gemini client bootstrap. Connectivity only until Week 3 AI pipeline."""

from __future__ import annotations

import time
from typing import Any

from app.core.config import get_settings

# Prefer lite/flash models for connectivity checks (cheap + usually available).
DEFAULT_FLASH_MODEL = "gemini-2.5-flash-lite"
_FALLBACK_MODELS = (
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
)

_cache: dict[str, Any] = {"ok": None, "detail": "", "expires_at": 0.0}
_CACHE_TTL_SECONDS = 60.0


def gemini_configured() -> bool:
    return bool(get_settings().gemini_api_key)


def _client():
    from google import genai

    settings = get_settings()
    return genai.Client(api_key=settings.gemini_api_key)


def _probe() -> tuple[bool, str]:
    """Live check: list models (confirms auth without a generate call)."""
    settings = get_settings()
    if not settings.gemini_api_key:
        return False, "GEMINI_API_KEY is not set"

    try:
        client = _client()
        for model in client.models.list():
            name = getattr(model, "name", None) or str(model)
            if name:
                return True, "ok"
        return False, "no_models"
    except Exception as exc:  # noqa: BLE001
        return False, type(exc).__name__


def check_gemini(*, force: bool = False) -> tuple[bool, str]:
    """Return (ok, detail) with a short TTL cache. Never include the API key."""
    now = time.monotonic()
    if (
        not force
        and _cache["ok"] is not None
        and now < float(_cache["expires_at"])
    ):
        return bool(_cache["ok"]), str(_cache["detail"])

    ok, detail = _probe()
    _cache["ok"] = ok
    _cache["detail"] = detail
    _cache["expires_at"] = now + _CACHE_TTL_SECONDS
    return ok, detail


def send_test_generate() -> tuple[str, str] | None:
    """Tiny generate_content call. Returns (model_id, text) or None."""
    if not gemini_configured():
        return None

    from google.genai import types

    client = _client()
    last_error: str | None = None
    for model_id in _FALLBACK_MODELS:
        try:
            response = client.models.generate_content(
                model=model_id,
                contents="Reply with exactly one word: ok",
                config=types.GenerateContentConfig(max_output_tokens=64),
            )
            text = (response.text or "").strip()
            if text:
                check_gemini(force=True)
                return model_id, text
            last_error = "empty_response"
        except Exception as exc:  # noqa: BLE001
            last_error = type(exc).__name__
            continue

    raise RuntimeError(f"Gemini generate failed for all fallback models ({last_error})")
