"""Free-AI mode helpers and logo/preview extraction (pure functions, no network)."""

from app.services.fetcher import extract_images
from app.services.llm import _extract_json, _is_quota_error, _openrouter_free


def test_extract_images_prefers_largest_icon_and_og_image():
    html = """
    <head>
      <link rel="icon" href="/favicon-32.png" sizes="32x32">
      <link rel="apple-touch-icon" href="/apple.png">
      <link rel="mask-icon" href="/mask.svg">
      <meta content="https://cdn.example.com/share.png" property="og:image">
    </head>"""
    out = extract_images(html, "https://example.com/home")
    assert out["logo_url"] == "https://example.com/apple.png"
    assert out["image_url"] == "https://cdn.example.com/share.png"


def test_extract_images_https_only_and_favicon_fallback():
    html = '<meta property="og:image" content="http://insecure.example.com/a.png">'
    out = extract_images(html, "https://tool.dev/")
    assert out["image_url"] is None  # never hotlink plain-http images
    assert out["logo_url"] == "https://tool.dev/favicon.ico"


def test_quota_error_detection():
    assert _is_quota_error(RuntimeError("429 RESOURCE_EXHAUSTED GenerateRequestsPerDay")) == (True, True)
    assert _is_quota_error(RuntimeError("429 rate limit: requests per minute")) == (True, False)
    assert _is_quota_error(RuntimeError("503 overloaded")) == (False, False)


def test_extract_json_strips_code_fences():
    assert _extract_json('```json\n{"a": 1}\n```') == '{"a": 1}'
    assert _extract_json('Sure! {"a": {"b": 2}} done') == '{"a": {"b": 2}}'


def test_free_mode_never_calls_paid_models(monkeypatch):
    from app.core import config

    class S:  # minimal settings stub
        ai_free_models = "openai/gpt-5"  # a PAID model id must be skipped
        openrouter_base_url = "https://example.invalid"
        openrouter_api_key = "x"

    monkeypatch.setattr("app.services.llm.get_settings", lambda: S())
    called = []
    monkeypatch.setattr("httpx.post", lambda *a, **k: called.append(1))
    try:
        _openrouter_free("prompt")
    except RuntimeError:
        pass
    assert called == []
    assert config  # silence unused import


def test_busy_ai_errors_get_more_retries_than_real_errors():
    from app.services.pipeline import _ai_busy

    class ServerError(Exception):
        pass

    try:
        try:
            raise ServerError("503 UNAVAILABLE. The model is overloaded.")
        except ServerError as inner:
            raise RuntimeError("all models failed: RuntimeError") from inner
    except RuntimeError as exc:
        assert _ai_busy(exc) is True
    assert _ai_busy(ValueError("Invalid JSON in listing")) is False


def test_embeddings_pause_instead_of_paid_fallback(monkeypatch):
    """Free mode: a used-up Gemini embeddings allowance pauses embeddings; OpenRouter (paid) is never called."""
    import pytest

    from app.services import embeddings as emb

    class Quota(Exception):
        pass

    calls = {"openrouter": 0, "gemini": 0}

    def gemini(_texts):
        calls["gemini"] += 1
        raise Quota("429 RESOURCE_EXHAUSTED. {'retryDelay': '120s'}")

    def openrouter(_texts):
        calls["openrouter"] += 1
        return [[0.0]]

    monkeypatch.setattr(emb, "_embed_texts_gemini", gemini)
    monkeypatch.setattr(emb, "embed_texts_openrouter", openrouter)
    monkeypatch.setattr(emb, "gemini_configured", lambda: True)
    monkeypatch.setattr(emb, "openrouter_configured", lambda: True)
    monkeypatch.setattr(emb, "_gemini_paused_until", 0.0)
    monkeypatch.setattr(emb, "get_settings", lambda: type("S", (), {"embeddings_prefer": "gemini"})())

    with pytest.raises(emb.EmbeddingsPaused):
        emb.embed_texts(["a"])
    assert not emb.embeddings_available()
    with pytest.raises(emb.EmbeddingsPaused):
        emb.embed_texts(["b"])  # paused: Gemini is not called again
    assert calls == {"openrouter": 0, "gemini": 1}
