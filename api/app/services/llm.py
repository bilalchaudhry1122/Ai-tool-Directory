"""Structured listing generation with Gemini, with cost logging to `ai_calls`."""

from __future__ import annotations

import json
import logging
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models.ai_call import AiCall
from app.db.models.constants import CATEGORY_SLUGS, PRICE_TYPES

logger = logging.getLogger("services.llm")

try:  # LangSmith tracing when configured; harmless no-op otherwise
    from langsmith import traceable
except Exception:  # noqa: BLE001
    def traceable(**_kw):  # type: ignore[no-redef]
        return lambda fn: fn


class Feature(BaseModel):
    title: str = Field(description="2-5 word feature name")
    detail: str = Field(description="One sentence, in our own words")


class QA(BaseModel):
    question: str
    answer: str


class Listing(BaseModel):
    is_ai_tool: bool = Field(description="True if the product's core value uses AI/ML")
    is_product: bool = Field(
        description="True if the page is a usable product, app, service, API, library or "
        "open-source project. False for news articles, blog posts, papers, parked domains, "
        "login walls or error pages."
    )
    confidence: float = Field(description="0.0-1.0: how sure you are about this listing")
    name: str = Field(description="Clean product name only, e.g. 'Ollama' (no 'Show HN:')")
    tagline: str = Field(description="Max 90 characters, plain and specific")
    category: str = Field(description="Exactly one of: " + ", ".join(CATEGORY_SLUGS))
    price_type: str = Field(description="Exactly one of: " + ", ".join(PRICE_TYPES))
    pricing_summary: str = Field(
        description="1-2 sentences on pricing ONLY if stated on the page, else 'Pricing not stated on the website.'"
    )
    description: str = Field(description="90-160 words, 2 short paragraphs, original wording")
    key_features: list[Feature] = Field(description="3-6 features")
    use_cases: list[str] = Field(description="3-5 concrete use cases, one sentence each")
    audience: list[str] = Field(description="2-5 groups who benefit, e.g. 'Data engineers'")
    faq: list[QA] = Field(description="2-4 helpful questions a visitor would ask, answered from the page")
    tags: list[str] = Field(description="3-6 short lowercase tags")
    red_flags: list[str] = Field(
        description="Problems a reviewer should know: scam signs, adult/gambling content, "
        "crypto get-rich schemes, broken/empty site, mismatch between name and page. Empty if none."
    )


SYSTEM = f"""You write listings for an AI tools directory.
Rules:
- Use ONLY facts found in the provided website text. Never invent prices, features, numbers,
  customers or integrations. If something is not stated, say so plainly.
- Write ORIGINAL sentences. Never copy more than 6 consecutive words from the website text.
- Neutral, helpful tone. No hype words ("revolutionary", "game-changing", "cutting-edge").
- category must be one of: {", ".join(CATEGORY_SLUGS)} (prefer a specific one over "other").
- price_type must be one of: {", ".join(PRICE_TYPES)}. Use "open-source" for free self-hostable code.
- English only."""


@dataclass
class LlmResult:
    listing: BaseModel  # a Listing, or a BlogDraft for blog posts
    model: str
    input_tokens: int
    output_tokens: int
    cost_usd: float
    provider: str = "gemini"


def estimate_cost(input_tokens: int, output_tokens: int) -> float:
    s = get_settings()
    return round(
        input_tokens * s.ai_price_input_per_m / 1e6 + output_tokens * s.ai_price_output_per_m / 1e6,
        6,
    )


def spent_today(session: Session) -> float:
    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    total = (
        session.query(func.coalesce(func.sum(AiCall.cost_usd), 0))
        .filter(AiCall.created_at >= start)
        .scalar()
    )
    return float(total or 0)


class QuotaExhausted(RuntimeError):
    """Every AI provider's free allowance is used up for now; try again after the reset."""


# ---- free-quota bookkeeping (Redis, shared by the worker and the API process) -----------

def _pause_key(provider: str) -> str:
    return f"ai:pause:{provider}"


def _seconds_until_reset(provider: str, daily: bool) -> int:
    if not daily:
        return 65  # per-minute limit: wait a minute
    now = datetime.now(timezone.utc)
    if provider == "gemini":  # Gemini daily quotas reset at midnight US Pacific time
        from zoneinfo import ZoneInfo

        local = now.astimezone(ZoneInfo("America/Los_Angeles"))
        nxt = (local + timedelta(days=1)).replace(hour=0, minute=5, second=0, microsecond=0)
        return max(60, int((nxt - local).total_seconds()))
    nxt = (now + timedelta(days=1)).replace(hour=0, minute=5, second=0, microsecond=0)  # 00:00 UTC
    return max(60, int((nxt - now).total_seconds()))


def pause_provider(provider: str, *, daily: bool) -> None:
    try:
        from app.queue.redis_client import get_redis

        get_redis().set(_pause_key(provider), "daily" if daily else "minute",
                        ex=_seconds_until_reset(provider, daily))
    except Exception:  # noqa: BLE001
        logger.warning("could not record AI pause for %s", provider)


def provider_paused(provider: str) -> bool:
    try:
        from app.queue.redis_client import get_redis

        return bool(get_redis().exists(_pause_key(provider)))
    except Exception:  # noqa: BLE001
        return False


def providers() -> list[str]:
    """Providers in the order we try them (only those with a key)."""
    s = get_settings()
    out = []
    for p in [x.strip() for x in s.ai_provider_order.split(",") if x.strip()]:
        if p == "gemini" and s.gemini_api_key:
            out.append(p)
        elif p == "openrouter_free" and s.openrouter_api_key and s.ai_free_models.strip():
            out.append(p)
    return out


def all_providers_paused() -> bool:
    ps = providers()
    return bool(ps) and all(provider_paused(p) for p in ps)


def _is_quota_error(exc: Exception) -> tuple[bool, bool]:
    """(is_rate_limit, is_daily) from a provider error."""
    text = f"{type(exc).__name__} {exc}"
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    if code == 429 or "429" in text or "RESOURCE_EXHAUSTED" in text or "rate limit" in text.lower():
        low = text.lower()
        daily = any(w in low for w in ("perday", "per day", "per_day", "daily", "free-models-per-day"))
        return True, daily
    return False, False


# ---- providers ----------------------------------------------------------------------------

_pace_lock = threading.Lock()
_last_call = [0.0]


def _space_calls(min_interval: float) -> None:
    """Keep at least `min_interval` seconds between Gemini calls in this process."""
    with _pace_lock:
        wait = _last_call[0] + min_interval - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_call[0] = time.monotonic()


def _gemini(prompt: str, schema: type[BaseModel] = Listing, system: str = SYSTEM,
            max_tokens: int = 2048) -> LlmResult:
    from google import genai
    from google.genai import types

    settings = get_settings()
    # 60 s cap per call so one slow response cannot stall a whole batch.
    client = genai.Client(
        api_key=settings.gemini_api_key, http_options=types.HttpOptions(timeout=60_000)
    )
    config = types.GenerateContentConfig(
        system_instruction=system,
        response_mime_type="application/json",
        response_schema=schema,
        temperature=0.4,
        max_output_tokens=max_tokens,
    )
    last: Exception | None = None
    for model in (settings.ai_model_primary, settings.ai_model_fallback):
        try:
            _space_calls(settings.ai_min_interval_seconds)
            resp = client.models.generate_content(model=model, contents=prompt, config=config)
            listing = resp.parsed
            if not isinstance(listing, schema):
                listing = schema.model_validate_json(resp.text or "")
            usage = resp.usage_metadata
            tin = int(getattr(usage, "prompt_token_count", 0) or 0)
            tout = int(getattr(usage, "candidates_token_count", 0) or 0) + int(
                getattr(usage, "thoughts_token_count", 0) or 0
            )
            return LlmResult(listing, model, tin, tout, estimate_cost(tin, tout), "gemini")
        except Exception as exc:  # noqa: BLE001 — try the fallback model
            logger.warning("model %s failed: %s", model, type(exc).__name__)
            if _is_quota_error(exc)[0]:
                raise  # quota: the caller pauses Gemini and moves on
            last = exc
    raise RuntimeError(f"gemini models failed: {type(last).__name__}") from last


def _extract_json(text: str) -> str:
    text = (text or "").strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text
        text = text.rsplit("```", 1)[0]
    start, end = text.find("{"), text.rfind("}")
    return text[start:end + 1] if start >= 0 and end > start else text


def _openrouter_free(prompt: str, schema: type[BaseModel] = Listing, system: str = SYSTEM,
                     max_tokens: int = 2048) -> LlmResult:
    """OpenRouter ':free' models — never billed (50 requests/day without purchased credits)."""
    import httpx

    s = get_settings()
    system = system + "\nReply with ONE JSON object only, matching this JSON schema:\n" + json.dumps(
        schema.model_json_schema())
    last: Exception | None = None
    limited = 0
    # Reasoning models spend tokens "thinking" before answering. Listings keep a short think;
    # long writing (blog posts) turns it off — on 9 Dec a free model spent 7,606 of 8,000 tokens
    # thinking and the post came back cut off mid-sentence.
    reasoning = ({"effort": "low", "exclude": True} if schema is Listing else {"enabled": False})
    models = [m.strip() for m in s.ai_free_models.split(",") if m.strip().endswith(":free")]
    for model in models:  # safety: free mode never calls a paid model (no ':free' suffix)
        try:
            r = httpx.post(
                f"{s.openrouter_base_url.rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {s.openrouter_api_key}",
                         "X-Title": "AI Tools Directory"},
                json={"model": model, "temperature": 0.4, "max_tokens": 8000,
                      "reasoning": reasoning,
                      "response_format": {"type": "json_object"},
                      "messages": [{"role": "system", "content": system},
                                   {"role": "user", "content": prompt}]},
                timeout=120,
            )
            if r.status_code == 429:
                if "per-day" in r.text or "per day" in r.text.lower():
                    raise RuntimeError(f"429 rate limit free-models-per-day {r.text[:150]}")
                limited += 1  # this model is busy upstream: try the next one
                last = RuntimeError(f"429 rate limit {r.text[:150]}")
                logger.warning("free model %s busy upstream", model)
                continue
            r.raise_for_status()
            body = r.json()
            choice = body["choices"][0]
            content = choice["message"].get("content") or ""
            if choice.get("finish_reason") == "length":
                raise RuntimeError("answer cut off: model ran out of tokens")
            listing = schema.model_validate_json(_extract_json(content))
            usage = body.get("usage") or {}
            return LlmResult(listing, model, int(usage.get("prompt_tokens") or 0),
                             int(usage.get("completion_tokens") or 0), 0.0, "openrouter")
        except Exception as exc:  # noqa: BLE001
            logger.warning("free model %s failed: %s", model, str(exc)[:120])
            if _is_quota_error(exc)[1]:
                raise  # daily allowance used up: caller pauses OpenRouter until 00:00 UTC
            last = exc
    if models and limited == len(models):
        raise last  # every free model busy: caller pauses for a minute
    raise RuntimeError(f"free models failed: {type(last).__name__}") from last


@traceable(name="generate_listing", run_type="llm")
def generate_listing(prompt: str) -> LlmResult:
    """A tool listing (see `_generate`)."""
    return _generate(prompt, Listing, SYSTEM, 2048)


def _generate(prompt: str, schema: type[BaseModel], system: str, max_tokens: int) -> LlmResult:
    """Try each provider in order, skipping any whose free allowance is used up.
    Raises QuotaExhausted when every provider is paused, RuntimeError on other failures."""
    calls = {"gemini": _gemini, "openrouter_free": _openrouter_free}
    last: Exception | None = None
    tried = False
    for p in providers():
        if provider_paused(p):
            continue
        tried = True
        try:
            return calls[p](prompt, schema, system, max_tokens)
        except Exception as exc:  # noqa: BLE001
            is_rate, daily = _is_quota_error(exc)
            if is_rate:
                logger.warning("%s rate-limited (%s); pausing it", p, "daily" if daily else "per minute")
                pause_provider(p, daily=daily)
            last = exc
    if not tried or (last is not None and all_providers_paused()):
        raise QuotaExhausted("free AI allowance used up; resumes after the daily reset")
    raise RuntimeError(f"all models failed: {type(last).__name__}") from last


def log_ai_call(session: Session, result: LlmResult, *, candidate_id: uuid.UUID | None,
                task: str = "listing") -> None:
    session.add(
        AiCall(
            task=task,
            model=result.model,
            provider=result.provider,
            input_tokens=result.input_tokens,
            output_tokens=result.output_tokens,
            cost_usd=Decimal(str(result.cost_usd)),
            candidate_id=candidate_id,
        )
    )


# ---- blog posts (news roundups) ----------------------------------------------------------

class BlogPoint(BaseModel):
    heading: str = Field(description="3-9 word heading for this piece of news")
    body: str = Field(description="60-120 words in your own words: what happened and why it matters")
    sources: list[int] = Field(description="Numbers of the sources this point is based on, e.g. [2] or [1, 4]")


class BlogDraft(BaseModel):
    on_topic: bool = Field(description="True if enough of the sources are really about the keyword")
    confidence: float = Field(description="0.0-1.0: how well the sources support a useful roundup")
    title: str = Field(description="Specific headline, max 90 characters, no clickbait, no year in brackets")
    summary: str = Field(description="1-2 sentences, max 200 characters, for search results and cards")
    intro: str = Field(description="50-90 words setting the scene for this week's news on the keyword")
    points: list[BlogPoint] = Field(description="3-6 news points, most important first; skip off-topic sources")
    takeaway: str = Field(description="40-80 words: what this means for people choosing AI tools")
    tools_to_try: list[str] = Field(description="0-4 slugs copied exactly from the TOOLS list, only if relevant")
    faq: list[QA] = Field(description="2-3 questions a reader would ask, answered only from the sources")


BLOG_SYSTEM = """You write short weekly news roundups for an AI tools directory blog.
Rules:
- Use ONLY facts stated in the numbered sources. Never invent numbers, quotes, dates, prices,
  people or product names. If sources disagree, say so.
- Every point must list the numbers of the sources it is based on.
- Skip sources that are not really about the keyword.
- Write ORIGINAL sentences. Never copy more than 6 consecutive words from a source.
  No quotes from the sources.
- Do not write web addresses in the text; links are added from the source numbers.
- Neutral, plain English. No hype words ("revolutionary", "game-changing", "groundbreaking").
- tools_to_try: only slugs from the TOOLS list, never others."""


@traceable(name="generate_post", run_type="llm")
def generate_post(prompt: str) -> LlmResult:
    """A blog news roundup (same free providers and pause rules as listings)."""
    return _generate(prompt, BlogDraft, BLOG_SYSTEM, 4096)


# ---- blog guides (written from our own listings) ----------------------------------------

class GuideSection(BaseModel):
    heading: str = Field(description="3-9 word heading, e.g. a use case or a type of tool")
    body: str = Field(description="70-140 words in your own words: who this suits, what to compare, "
                                  "and which listed tools fit, using only facts from the TOOLS data")
    tools: list[str] = Field(description="1-3 slugs copied exactly from the TOOLS list that this section is about")


class GuideDraft(BaseModel):
    on_topic: bool = Field(description="True if enough of the TOOLS really fit the topic")
    confidence: float = Field(description="0.0-1.0: how well the TOOLS data supports a useful guide")
    title: str = Field(description="Clear, specific title, max 90 characters, no clickbait, no year in brackets")
    summary: str = Field(description="1-2 sentences, max 200 characters, for search results and cards")
    intro: str = Field(description="50-90 words: who this guide is for and what it helps them decide")
    points: list[GuideSection] = Field(description="3-6 sections, most useful first")
    takeaway: str = Field(description="40-80 words: how to choose, as practical advice")
    faq: list[QA] = Field(description="2-3 questions a reader would ask, answered only from the TOOLS data")


GUIDE_SYSTEM = """You write practical buyer's guides for an AI tools directory.
Rules:
- Use ONLY facts in the TOOLS data (what each tool does, features, pricing summary, audience).
  Never invent prices, numbers, features, ratings, or tools that are not listed.
- Never claim you tested, used, ranked or benchmarked the tools. Describe and compare only.
- Mention tools by name in the text, and list the slugs of the tools each section covers.
- Write ORIGINAL sentences. Never copy more than 6 consecutive words from the TOOLS data.
- Do not write web addresses. Neutral, plain English for non-experts.
  No hype words ("revolutionary", "game-changing", "best-in-class")."""


@traceable(name="generate_guide", run_type="llm")
def generate_guide(prompt: str) -> LlmResult:
    """A blog guide built from our own listings (same free providers and pause rules)."""
    return _generate(prompt, GuideDraft, GUIDE_SYSTEM, 4096)
