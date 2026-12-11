"""GitHub source via REST Search API (repositories)."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

import httpx

from app.core.config import get_settings
from app.sources.base import CandidateIn
from app.sources.url_normalize import normalize_website_url

SOURCE_KEY = "github"
SOURCE_NAME = "GitHub"
SOURCE_TRUST_LEVEL = "medium"

SEARCH_URL = "https://api.github.com/search/repositories"
USER_AGENT = "AI-Tools-Directory/0.1 (+https://github.com/local/Ai-tool-Directory; github-source)"
API_VERSION = "2022-11-28"

# Recent AI-ish repos; prefer homepage when present.
DEFAULT_LOOKBACK_DAYS = 14
PER_PAGE = 50
MAX_PAGES = 2
MAX_CANDIDATES = 100
MIN_STARS = 0

logger = logging.getLogger("sources.github")


def _headers() -> dict[str, str]:
    settings = get_settings()
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION,
        "User-Agent": USER_AGENT,
    }
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"
    return headers


def _parse_found_at(item: dict) -> datetime:
    for key in ("created_at", "pushed_at", "updated_at"):
        raw = item.get(key)
        if isinstance(raw, str):
            try:
                return datetime.fromisoformat(raw.replace("Z", "+00:00"))
            except ValueError:
                continue
    return datetime.now(timezone.utc)


def _pick_website_url(item: dict) -> str | None:
    homepage = (item.get("homepage") or "").strip()
    if homepage:
        if homepage.startswith("http://") or homepage.startswith("https://"):
            url = homepage
        else:
            url = f"https://{homepage}"
        if normalize_website_url(url):
            return url

    html_url = (item.get("html_url") or "").strip()
    if html_url and normalize_website_url(html_url):
        return html_url
    return None


def _item_to_candidate(item: dict) -> CandidateIn | None:
    website = _pick_website_url(item)
    if not website:
        return None

    name = (item.get("full_name") or item.get("name") or "").strip()
    if not name:
        return None

    description = (item.get("description") or "").strip()
    # Skip empty noise when we only have a github.com URL and no description.
    if not description and "github.com" in website.lower():
        return None

    topics = item.get("topics") or []
    topic_line = ", ".join(t for t in topics if isinstance(t, str))[:300]
    stars = item.get("stargazers_count")
    raw_parts = [f"GitHub repo: {name}"]
    if description:
        raw_parts.append(description[:2000])
    if topic_line:
        raw_parts.append(f"topics: {topic_line}")
    if isinstance(stars, int):
        raw_parts.append(f"stars: {stars}")

    return CandidateIn(
        name=name[:512],
        website_url=website,
        raw_text="\n\n".join(raw_parts),
        source_key=SOURCE_KEY,
        found_at=_parse_found_at(item),
    )


def _build_query(*, lookback_days: int) -> str:
    since = (datetime.now(timezone.utc) - timedelta(days=lookback_days)).date().isoformat()
    # Qualifiers: keyword match + recently created
    return f"(AI OR LLM OR GPT) in:name,description,topics created:>{since}"


async def fetch_candidates(
    *,
    lookback_days: int = DEFAULT_LOOKBACK_DAYS,
    per_page: int = PER_PAGE,
    max_pages: int = MAX_PAGES,
    min_stars: int = MIN_STARS,
) -> list[CandidateIn]:
    """Fetch recently created GitHub repos that look like AI tools."""
    results: list[CandidateIn] = []
    seen_urls: set[str] = set()
    query = _build_query(lookback_days=lookback_days)

    async with httpx.AsyncClient(timeout=40.0, headers=_headers()) as client:
        for page in range(1, max_pages + 1):
            if len(results) >= MAX_CANDIDATES:
                break
            params = {
                "q": query,
                "sort": "stars",
                "order": "desc",
                "per_page": min(per_page, 100),
                "page": page,
            }
            response = await client.get(SEARCH_URL, params=params)
            if response.status_code == 401:
                raise RuntimeError("GitHub auth failed (check GITHUB_TOKEN)")
            if response.status_code == 403:
                raise RuntimeError("GitHub rate limited or forbidden (403)")
            response.raise_for_status()
            payload = response.json()
            items = payload.get("items") or []
            if not items:
                break

            for item in items:
                stars = item.get("stargazers_count")
                if isinstance(stars, int) and stars < min_stars:
                    continue
                candidate = _item_to_candidate(item)
                if candidate is None:
                    continue
                key = normalize_website_url(str(candidate.website_url))
                if not key or key in seen_urls:
                    continue
                seen_urls.add(key)
                results.append(candidate)
                if len(results) >= MAX_CANDIDATES:
                    break

            # Search API caps at 1000 results; stop early if thin page
            if len(items) < per_page:
                break

    capped = results[:MAX_CANDIDATES]
    logger.info(
        "GitHub fetch returned %s candidates (token=%s)",
        len(capped),
        "yes" if get_settings().github_token else "no",
    )
    return capped
