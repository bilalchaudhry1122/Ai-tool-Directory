"""OpenRouter client (OpenAI-compatible). Optional until OPENROUTER_API_KEY is set."""

from __future__ import annotations

import logging
import httpx

from app.core.config import get_settings
from app.db.models.constants import EMBEDDING_DIMENSIONS

logger = logging.getLogger("core.openrouter")


def openrouter_configured() -> bool:
    return bool(get_settings().openrouter_api_key)


def check_openrouter() -> tuple[bool, str]:
    """Lightweight auth check against OpenRouter models list."""
    settings = get_settings()
    if not settings.openrouter_api_key:
        return False, "OPENROUTER_API_KEY is not set"

    try:
        with httpx.Client(timeout=20.0) as client:
            response = client.get(
                f"{settings.openrouter_base_url.rstrip('/')}/models",
                headers={
                    "Authorization": f"Bearer {settings.openrouter_api_key}",
                    "HTTP-Referer": "https://github.com/local/Ai-tool-Directory",
                    "X-Title": "AI Tools Directory",
                },
            )
            response.raise_for_status()
        return True, "ok"
    except Exception as exc:  # noqa: BLE001
        return False, type(exc).__name__


def _headers() -> dict[str, str]:
    settings = get_settings()
    return {
        "Authorization": f"Bearer {settings.openrouter_api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://github.com/local/Ai-tool-Directory",
        "X-Title": "AI Tools Directory",
    }


def embed_texts_openrouter(texts: list[str]) -> list[list[float]]:
    """Create embeddings via OpenRouter (OpenAI-compatible embeddings API)."""
    settings = get_settings()
    if not settings.openrouter_api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not set")
    if not texts:
        return []

    url = f"{settings.openrouter_base_url.rstrip('/')}/embeddings"
    payload = {
        "model": settings.openrouter_embedding_model,
        "input": texts,
        "dimensions": EMBEDDING_DIMENSIONS,
    }
    with httpx.Client(timeout=60.0) as client:
        response = client.post(url, headers=_headers(), json=payload)
        response.raise_for_status()
        data = response.json()

    items = data.get("data") or []
    # Ensure order by index
    items = sorted(items, key=lambda row: row.get("index", 0))
    vectors = [row.get("embedding") or [] for row in items]
    if len(vectors) != len(texts):
        raise RuntimeError("OpenRouter embeddings count mismatch")
    return vectors
