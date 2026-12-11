"""Fresh AI news for a blog keyword, from free and official sources only.

- Publishers' public RSS/Atom feeds (made for syndication); robots.txt is respected.
- Hacker News stories via the Algolia API (the same API our tool discovery uses).

Google News links are encoded redirects that cannot be opened reliably, and GDELT refuses
most requests without a paid arrangement, so neither is used.
"""

from __future__ import annotations

import asyncio
import html
import logging
import re
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

import httpx

from app.services.fetcher import robots_allows, user_agent
from app.sources.url_normalize import normalize_website_url, strip_tracking

logger = logging.getLogger("services.news")

# Public AI news feeds (all answered with fresh items when this list was made).
FEEDS: tuple[str, ...] = (
    "https://techcrunch.com/category/artificial-intelligence/feed/",
    "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
    "https://www.technologyreview.com/topic/artificial-intelligence/feed",
    "https://feeds.arstechnica.com/arstechnica/technology-lab",
    "https://www.wired.com/feed/tag/ai/latest/rss",
    "https://www.marktechpost.com/feed/",
    "https://huggingface.co/blog/feed.xml",
    "https://blog.google/technology/ai/rss/",
    "https://openai.com/news/rss.xml",
    "https://the-decoder.com/feed/",
    "https://www.zdnet.com/topic/artificial-intelligence/rss.xml",
    "https://siliconangle.com/category/ai/feed/",
)
HN_SEARCH = "https://hn.algolia.com/api/v1/search"
HN_MIN_POINTS = 15
FEED_CACHE_SECONDS = 30 * 60
MAX_PER_SITE = 2

# Words that say nothing about the topic on an AI news feed.
_STOP = frozenset({"ai", "a", "an", "the", "and", "or", "for", "of", "in", "on", "to", "with",
                   "new", "latest", "news", "tool", "tools", "artificial", "intelligence"})
_TAG = re.compile(r"<[^>]+>")
_ATOM = "{http://www.w3.org/2005/Atom}"

_feed_cache: dict[str, tuple[float, list["NewsItem"]]] = {}


@dataclass
class NewsItem:
    title: str
    url: str
    site: str
    published_at: datetime
    summary: str = ""
    origin: str = "feed"  # feed | hackernews

    def as_source(self, n: int) -> dict:
        return {"n": n, "title": self.title, "url": self.url, "site": self.site,
                "published_at": self.published_at.isoformat()}


def keyword_terms(keyword: str) -> list[str]:
    """Meaningful words of a keyword, e.g. 'AI video generation' -> ['video', 'generation']."""
    words = [w for w in re.findall(r"[a-z0-9][a-z0-9+#.-]*", keyword.lower()) if w not in _STOP]
    return words or [w for w in re.findall(r"[a-z0-9]+", keyword.lower())]


def matches(keyword: str, text: str) -> bool:
    """Every meaningful keyword word appears (endings may differ a little: agent/agents)."""
    low = text.lower()
    for term in keyword_terms(keyword):
        stem = term[:-1] if len(term) > 4 and term.endswith("s") else term
        # a short ending is fine (agent/agents, model/models), a longer word is not (video/videogames)
        if not re.search(r"(?<![a-z0-9])" + re.escape(stem) + r"[a-z]{0,3}(?![a-z0-9])", low):
            return False
    return True


def _clean(text: str | None) -> str:
    return re.sub(r"\s+", " ", html.unescape(_TAG.sub(" ", text or ""))).strip()


def _date(value: str | None) -> datetime | None:
    if not value:
        return None
    value = value.strip()
    try:
        d = parsedate_to_datetime(value)  # RSS: "Mon, 08 Dec 2026 06:43:07 GMT"
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(value.replace("Z", "+00:00"))  # Atom: ISO 8601
        except ValueError:
            return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def site_of(url: str) -> str:
    return (urlparse(url).hostname or "").lower().removeprefix("www.")


def parse_feed(xml_text: str) -> list[NewsItem]:
    """RSS 2.0 and Atom. Items without a link, title or date are skipped."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []
    out: list[NewsItem] = []
    for item in root.iter("item"):  # RSS
        link = (item.findtext("link") or "").strip()
        when = _date(item.findtext("pubDate") or item.findtext("{http://purl.org/dc/elements/1.1/}date"))
        body = item.findtext("{http://purl.org/rss/1.0/modules/content/}encoded") or ""
        summary = _clean(body) if len(_clean(body)) > len(_clean(item.findtext("description"))) \
            else _clean(item.findtext("description"))
        _add(out, item.findtext("title"), link, when, summary)
    for entry in root.iter(f"{_ATOM}entry"):  # Atom
        link = ""
        for el in entry.findall(f"{_ATOM}link"):
            if el.get("rel", "alternate") == "alternate" and el.get("href"):
                link = el.get("href", "")
                break
        when = _date(entry.findtext(f"{_ATOM}published") or entry.findtext(f"{_ATOM}updated"))
        summary = _clean(entry.findtext(f"{_ATOM}content") or entry.findtext(f"{_ATOM}summary"))
        _add(out, entry.findtext(f"{_ATOM}title"), link, when, summary)
    return out


def _add(out: list[NewsItem], title: str | None, link: str, when: datetime | None, summary: str) -> None:
    title = _clean(title)
    if not title or not when or not link.startswith(("http://", "https://")):
        return
    url = strip_tracking(link)
    out.append(NewsItem(title=title[:200], url=url, site=site_of(url), published_at=when,
                        summary=summary[:6000]))


async def _feed(client: httpx.AsyncClient, url: str) -> list[NewsItem]:
    cached = _feed_cache.get(url)
    if cached and time.monotonic() - cached[0] < FEED_CACHE_SECONDS:
        return cached[1]
    try:
        if not await robots_allows(client, url):
            return []
        resp = await client.get(url, follow_redirects=True)
        if resp.status_code >= 400:
            logger.info("feed %s answered %s", url, resp.status_code)
            return []
        items = parse_feed(resp.text)
    except Exception as exc:  # noqa: BLE001 - one broken feed never stops the others
        logger.info("feed %s failed: %s", url, type(exc).__name__)
        return []
    _feed_cache[url] = (time.monotonic(), items)
    return items


async def _hackernews(client: httpx.AsyncClient, keyword: str, since: datetime) -> list[NewsItem]:
    params = {"query": keyword, "tags": "story", "hitsPerPage": 30,
              "numericFilters": f"created_at_i>{int(since.timestamp())},points>={HN_MIN_POINTS}"}
    try:
        resp = await client.get(HN_SEARCH, params=params)
        resp.raise_for_status()
        hits = resp.json().get("hits", [])
    except Exception as exc:  # noqa: BLE001
        logger.info("HN search failed: %s", type(exc).__name__)
        return []
    out: list[NewsItem] = []
    for h in hits:
        url = h.get("url") or ""
        when = datetime.fromtimestamp(h.get("created_at_i") or 0, tz=timezone.utc)
        if url.startswith(("http://", "https://")) and h.get("title"):
            out.append(NewsItem(title=_clean(h["title"])[:200], url=strip_tracking(url),
                                site=site_of(url), published_at=when, origin="hackernews"))
    return out


def select(items: list[NewsItem], keyword: str, *, since: datetime, exclude_urls: set[str],
           limit: int) -> list[NewsItem]:
    """On-keyword, fresh, not used before, no duplicates, at most 2 per site, newest first."""
    seen: set[str] = set()
    per_site: dict[str, int] = {}
    out: list[NewsItem] = []
    for it in sorted(items, key=lambda i: i.published_at, reverse=True):
        key = normalize_website_url(it.url) or it.url
        if it.published_at < since or key in seen or key in exclude_urls:
            continue
        # The topic must be in the headline or the opening lines, not just mentioned in passing.
        if not matches(keyword, f"{it.title} {it.summary[:300]}"):
            continue
        if per_site.get(it.site, 0) >= MAX_PER_SITE:
            continue
        seen.add(key)
        per_site[it.site] = per_site.get(it.site, 0) + 1
        out.append(it)
        if len(out) >= limit:
            break
    return out


async def find_news(keyword: str, *, days: int = 7, exclude_urls: set[str] | None = None,
                    limit: int = 12, enough: int = 5) -> list[NewsItem]:
    """News from the last `days`; looks back twice as far when that finds fewer than `enough`."""
    now = datetime.now(timezone.utc)
    since = now - timedelta(days=days * 2)  # fetch the wider window once, then prefer the recent part
    headers = {"User-Agent": user_agent(), "Accept": "application/rss+xml, application/xml, */*"}
    async with httpx.AsyncClient(headers=headers, timeout=20.0) as client:
        sem = asyncio.Semaphore(4)

        async def one(url: str) -> list[NewsItem]:
            async with sem:
                return await _feed(client, url)

        batches = await asyncio.gather(*(one(u) for u in FEEDS), _hackernews(client, keyword, since))
    items = [it for batch in batches for it in batch]
    recent = select(items, keyword, since=now - timedelta(days=days), exclude_urls=exclude_urls or set(),
                    limit=limit)
    if len(recent) >= enough:
        return recent
    return select(items, keyword, since=since, exclude_urls=exclude_urls or set(), limit=limit)
