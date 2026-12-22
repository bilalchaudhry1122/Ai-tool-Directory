"""Text embeddings for near-duplicate checks.

Free mode (EMBEDDINGS_PREFER=gemini): only Gemini's free tier is used. When its daily
allowance runs out, embeddings pause until the reset and callers carry on without the
near-duplicate check (exact URL, same-tool key and same-site name checks still apply).
OpenRouter embeddings are paid, so they run only when EMBEDDINGS_PREFER=openrouter.
"""

from __future__ import annotations

import logging
import re
import time

from app.core.config import get_settings
from app.core.gemini_client import gemini_configured
from app.core.openrouter_client import embed_texts_openrouter, openrouter_configured
from app.db.models.constants import EMBEDDING_DIMENSIONS

logger = logging.getLogger("services.embeddings")

GEMINI_EMBED_MODEL = "gemini-embedding-001"


_gemini_paused_until = 0.0  # monotonic time; set when the free daily allowance is used up
_last_used: tuple[str, str] = ("gemini", GEMINI_EMBED_MODEL)  # (provider, model) of the last batch


def last_used() -> tuple[str, str]:
    """Provider and model that made the most recent embeddings, for the cost record."""
    return _last_used


class EmbeddingsPaused(RuntimeError):
    """The free embeddings allowance is used up for now."""


def _paid_allowed() -> bool:
    return get_settings().embeddings_prefer == "openrouter" and openrouter_configured()


def embeddings_available() -> bool:
    if _paid_allowed():
        return True
    return gemini_configured() and time.monotonic() >= _gemini_paused_until


def _quota_wait_seconds(exc: Exception) -> float | None:
    """Seconds until Gemini's free allowance resets, if exc is a quota error."""
    text = str(exc)
    if "RESOURCE_EXHAUSTED" not in text and "429" not in text:
        return None
    m = re.search(r"retryDelay'?:\s*'(\d+)s'", text)
    return float(m.group(1)) if m else 3600.0


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Return one embedding vector per input text (dim = EMBEDDING_DIMENSIONS)."""
    global _gemini_paused_until, _last_used
    cleaned = [(t or "").strip() or " " for t in texts]
    if not cleaned:
        return []

    if _paid_allowed():
        try:
            vectors = embed_texts_openrouter(cleaned)
            _last_used = ("openrouter", get_settings().openrouter_embedding_model)
            return vectors
        except Exception:
            logger.exception("OpenRouter embeddings failed; falling back to Gemini")

    if not gemini_configured():
        raise RuntimeError("No embeddings provider configured (Gemini)")
    if time.monotonic() < _gemini_paused_until:
        raise EmbeddingsPaused("Gemini free embeddings allowance used up; paused until reset")
    try:
        vectors = _embed_texts_gemini(cleaned)
        _last_used = ("gemini", GEMINI_EMBED_MODEL)
        return vectors
    except Exception as exc:
        wait = _quota_wait_seconds(exc)
        if wait is None:
            raise
        _gemini_paused_until = time.monotonic() + wait
        logger.warning("Gemini free embeddings allowance used up; pausing embeddings for %.0f min", wait / 60)
        raise EmbeddingsPaused(str(exc)[:200]) from exc


def embed_text(text: str) -> list[float]:
    return embed_texts([text])[0]


def _embed_texts_gemini(texts: list[str]) -> list[list[float]]:
    from google.genai import types

    from app.core.gemini_client import _client

    client = _client()
    # Batch in small chunks to stay within free-tier limits.
    out: list[list[float]] = []
    chunk_size = 16
    for i in range(0, len(texts), chunk_size):
        chunk = texts[i : i + chunk_size]
        response = client.models.embed_content(
            model=GEMINI_EMBED_MODEL,
            contents=chunk,
            config=types.EmbedContentConfig(
                task_type="SEMANTIC_SIMILARITY",
                output_dimensionality=EMBEDDING_DIMENSIONS,
            ),
        )
        embeddings = getattr(response, "embeddings", None) or []
        if len(embeddings) != len(chunk):
            # Some SDK paths return a single embedding for one content
            if len(chunk) == 1 and getattr(response, "embedding", None) is not None:
                values = list(response.embedding.values)
                out.append(values)
                continue
            raise RuntimeError("Gemini embeddings count mismatch")
        for emb in embeddings:
            values = list(getattr(emb, "values", None) or [])
            if len(values) != EMBEDDING_DIMENSIONS:
                raise RuntimeError(
                    f"Unexpected embedding size {len(values)} (want {EMBEDDING_DIMENSIONS})"
                )
            out.append(values)
    return out


def candidate_embed_text(*, name: str, website_url: str, raw_text: str = "") -> str:
    """Stable text used for near-duplicate detection."""
    snippet = (raw_text or "").strip().replace("\n", " ")
    if len(snippet) > 500:
        snippet = snippet[:500]
    return f"{name.strip()}\n{website_url.strip()}\n{snippet}".strip()
