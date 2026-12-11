"""Hacker News source via Algolia HN Search API (no API key)."""

from __future__ import annotations

import logging
from datetime import datetime, timezone

import httpx

from app.sources.base import CandidateIn
from app.sources.url_normalize import normalize_website_url

SOURCE_KEY = "hackernews"
SOURCE_NAME = "Hacker News"
SOURCE_TRUST_LEVEL = "medium"

ALGOLIA_URL = "https://hn.algolia.com/api/v1/search_by_date"
USER_AGENT = "AI-Tools-Directory/0.1 (+https://github.com/local/Ai-tool-Directory; week1-hn)"

# Algolia: tags=show_hn + simple query works; complex boolean queries often return 0.
DEFAULT_QUERY = "AI"
DEFAULT_TAGS = "show_hn"
# Extra passes catch more AI-tool launches without HTML scraping.
EXTRA_QUERIES = ("LLM", "GPT")
MAX_PAGES = 1
HITS_PER_PAGE = 40
MAX_CANDIDATES = 120

logger = logging.getLogger("sources.hackernews")


def _parse_found_at(hit: dict) -> datetime:
    ts = hit.get("created_at_i")
    if isinstance(ts, (int, float)):
        return datetime.fromtimestamp(ts, tz=timezone.utc)
    created = hit.get("created_at")
    if isinstance(created, str):
        try:
            return datetime.fromisoformat(created.replace("Z", "+00:00"))
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def _hit_to_candidate(hit: dict) -> CandidateIn | None:
    url = hit.get("url")
    if not url or not isinstance(url, str):
        return None
    if normalize_website_url(url) is None:
        return None

    title = (hit.get("title") or "").strip()
    if not title:
        return None

    raw_parts = [title]
    story_text = (hit.get("story_text") or "").strip()
    if story_text:
        raw_parts.append(story_text[:2000])

    return CandidateIn(
        name=title[:512],
        website_url=url.strip(),
        raw_text="\n\n".join(raw_parts),
        source_key=SOURCE_KEY,
        found_at=_parse_found_at(hit),
    )


async def _fetch_query(
    client: httpx.AsyncClient,
    *,
    query: str,
    tags: str,
    max_pages: int,
    hits_per_page: int,
    seen_urls: set[str],
    results: list[CandidateIn],
) -> None:
    for page in range(max_pages):
        params = {
            "query": query,
            "tags": tags,
            "page": page,
            "hitsPerPage": hits_per_page,
        }
        response = await client.get(ALGOLIA_URL, params=params)
        response.raise_for_status()
        payload = response.json()
        hits = payload.get("hits") or []
        if not hits:
            break

        for hit in hits:
            candidate = _hit_to_candidate(hit)
            if candidate is None:
                continue
            key = normalize_website_url(str(candidate.website_url))
            if not key or key in seen_urls:
                continue
            seen_urls.add(key)
            results.append(candidate)

        nb_pages = payload.get("nbPages")
        if isinstance(nb_pages, int) and page + 1 >= nb_pages:
            break
        if len(results) >= MAX_CANDIDATES:
            break


async def fetch_candidates(
    *,
    query: str = DEFAULT_QUERY,
    tags: str = DEFAULT_TAGS,
    max_pages: int = MAX_PAGES,
    hits_per_page: int = HITS_PER_PAGE,
) -> list[CandidateIn]:
    """Fetch recent Show HN stories that look like AI tool launches."""
    results: list[CandidateIn] = []
    seen_urls: set[str] = set()
    queries = [query, *[q for q in EXTRA_QUERIES if q.lower() != query.lower()]]

    async with httpx.AsyncClient(
        timeout=30.0,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    ) as client:
        for q in queries:
            if len(results) >= MAX_CANDIDATES:
                break
            await _fetch_query(
                client,
                query=q,
                tags=tags,
                max_pages=max_pages,
                hits_per_page=hits_per_page,
                seen_urls=seen_urls,
                results=results,
            )

    capped = results[:MAX_CANDIDATES]
    logger.info("HN fetch returned %s candidates (unique urls)", len(capped))
    return capped

