"""Polite page fetcher: robots.txt, per-domain rate limit, SSRF guard, DB cache.

Implements docs/scraping-rules.md rules 1, 2, 3 and 6.
"""

from __future__ import annotations

import asyncio
import hashlib
import ipaddress
import logging
import re
import socket
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from html import unescape
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models.page_cache import PageCache
from app.db.session import get_engine, run_db
from app.sources.url_normalize import normalize_website_url

logger = logging.getLogger("services.fetcher")

MAX_BYTES = 400_000
MAX_TEXT_CHARS = 20_000
MAX_REDIRECTS = 3
REQUEST_TIMEOUT = 15.0
ROBOTS_TTL_SECONDS = 3600
ROBOTS_RETRY_SECONDS = 600  # robots.txt could not be read: ask again after 10 minutes
_UNAVAILABLE = object()  # cache marker: robots.txt could not be read right now

_domain_locks: dict[str, asyncio.Lock] = {}
_domain_last: dict[str, float] = {}
_robots_cache: dict[str, tuple[float, object]] = {}

LINK_KEYWORDS = {
    "privacy": ("privacy",),
    "terms": ("terms", "tos"),
    "contact": ("contact", "support", "mailto:"),
    "pricing": ("pricing", "plans", "price"),
}


@dataclass
class FetchResult:
    url: str
    final_url: str | None = None
    status_code: int | None = None
    text: str = ""
    meta: dict = field(default_factory=dict)
    robots_allowed: bool | None = None
    from_cache: bool = False
    error: str | None = None

    @property
    def ok(self) -> bool:
        return self.error is None and self.status_code is not None and self.status_code < 400


def user_agent() -> str:
    contact = get_settings().crawler_contact_email.strip() or "contact-not-configured"
    return f"AIToolsDirectoryBot/0.1 (+mailto:{contact})"


def is_public_host(host: str) -> bool:
    """SSRF guard: every resolved address must be a public IP."""
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        return False
    if not infos:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        ):
            return False
    return True


async def _throttle(domain: str) -> None:
    lock = _domain_locks.setdefault(domain, asyncio.Lock())
    delay = get_settings().crawler_domain_delay_seconds
    async with lock:
        wait = _domain_last.get(domain, 0.0) + delay - time.monotonic()
        if wait > 0:
            await asyncio.sleep(wait)
        _domain_last[domain] = time.monotonic()


async def _get(client: httpx.AsyncClient, url: str) -> httpx.Response:
    """GET with manual redirect handling so every hop is SSRF-checked + throttled."""
    current = url
    for _ in range(MAX_REDIRECTS + 1):
        host = urlparse(current).hostname or ""
        if not host or not await asyncio.to_thread(is_public_host, host):
            raise PermissionError("non_public_host")
        await _throttle(host)
        resp = await client.get(current)
        if resp.is_redirect and resp.headers.get("location"):
            current = urljoin(current, resp.headers["location"])
            continue
        return resp
    raise RuntimeError("too_many_redirects")


async def robots_allows(client: httpx.AsyncClient, url: str) -> bool | None:
    """May our UA fetch `url`?

    True/False = what the site's robots.txt says (no robots file, 4xx => allowed).
    None = robots.txt could not be read right now (5xx, timeout, network error): do not fetch
    now, and do not record it as a "no" either: callers retry later (RFC 9309 treats this as a
    temporary full disallow).
    """
    parsed = urlparse(url)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    now = time.monotonic()
    cached = _robots_cache.get(origin)
    ttl = ROBOTS_RETRY_SECONDS if cached and cached[1] is _UNAVAILABLE else ROBOTS_TTL_SECONDS
    if cached and now - cached[0] < ttl:
        parser = cached[1]
    else:
        parser = None
        try:
            resp = await _get(client, f"{origin}/robots.txt")
            if resp.status_code < 400:
                parser = RobotFileParser()
                parser.parse(resp.text[:200_000].splitlines())
            elif resp.status_code < 500:
                parser = None  # no robots file => allow
            else:
                logger.warning("robots.txt unavailable for %s: HTTP %s", origin, resp.status_code)
                parser = _UNAVAILABLE
        except PermissionError:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.warning("robots.txt unavailable for %s: %s", origin, type(exc).__name__)
            parser = _UNAVAILABLE
        _robots_cache[origin] = (now, parser)
    if parser is _UNAVAILABLE:
        return None
    return True if parser is None else parser.can_fetch("AIToolsDirectoryBot", url)


# `|\Z`: a page cut off at MAX_BYTES can end inside a huge <style>/<script>; drop that too.
_SCRIPT_RE = re.compile(r"<(script|style|noscript|svg)\b.*?(?:</\1>|\Z)", re.S | re.I)
_TAG_RE = re.compile(r"<[^>]+>")
_TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.S | re.I)
_ANCHOR_RE = re.compile(r"<a\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", re.S | re.I)
_META_DESC_RE = re.compile(
    r"<meta[^>]+name=[\"']description[\"'][^>]+content=[\"']([^\"']*)[\"']", re.I
)


_TAG_META_RE = re.compile(r"<(meta|link)\b([^>]*)>", re.I)
_ATTR_RE = re.compile(r"([a-zA-Z:_-]+)\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)")


def _attrs(raw: str) -> dict[str, str]:
    return {k.lower(): unescape(v.strip("\"'")) for k, v in _ATTR_RE.findall(raw)}


def _https_url(base: str, href: str | None) -> str | None:
    if not href or href.startswith("data:"):
        return None
    url = urljoin(base, href.strip())
    if url.startswith("//"):
        url = "https:" + url
    return url[:1000] if url.startswith("https://") else None


def extract_images(html: str, base_url: str) -> dict:
    """The site's own logo/icon and share image (https only). Pure function."""
    icons: list[tuple[int, str]] = []
    og_image = None
    for kind, raw in _TAG_META_RE.findall(html[:200_000]):
        a = _attrs(raw)
        if kind.lower() == "meta":
            prop = (a.get("property") or a.get("name") or "").lower()
            if prop in ("og:image", "og:image:secure_url", "twitter:image") and not og_image:
                og_image = _https_url(base_url, a.get("content"))
        else:
            rel = (a.get("rel") or "").lower()
            if "icon" not in rel or "mask-icon" in rel:
                continue
            url = _https_url(base_url, a.get("href"))
            if not url:
                continue
            size = 0
            m = re.search(r"(\d+)x\d+", a.get("sizes") or "")
            if m:
                size = int(m.group(1))
            elif "apple-touch-icon" in rel:
                size = 180
            elif url.endswith(".svg"):
                size = 120
            icons.append((size, url))
    icons.sort(key=lambda x: -x[0])
    logo = icons[0][1] if icons else _https_url(base_url, "/favicon.ico")
    return {"logo_url": logo, "image_url": og_image}


def extract_page(html: str) -> tuple[str, dict]:
    """Return (visible text, meta) from raw HTML. Pure function."""
    html = html.replace("\x00", "")  # Postgres text can't hold NUL; some pages contain it
    title_match = _TITLE_RE.search(html)
    title = unescape(_TAG_RE.sub("", title_match.group(1))).strip() if title_match else ""
    desc_match = _META_DESC_RE.search(html)
    meta_desc = unescape(desc_match.group(1)).strip() if desc_match else ""

    anchors = " ".join(
        f"{href} {_TAG_RE.sub('', label)}".lower() for href, label in _ANCHOR_RE.findall(html)
    )
    link_flags = {
        key: any(word in anchors for word in words) for key, words in LINK_KEYWORDS.items()
    }

    stripped = _SCRIPT_RE.sub(" ", html)
    text = unescape(_TAG_RE.sub(" ", stripped))
    text = re.sub(r"\s+", " ", text).strip()[:MAX_TEXT_CHARS]

    return text, {"title": title[:300], "meta_description": meta_desc[:500], "links": link_flags}


@dataclass
class RawPage:
    url: str
    status_code: int | None = None
    html: str = ""
    robots_allowed: bool | None = None
    error: str | None = None


async def fetch_html(url: str, client: httpx.AsyncClient | None = None) -> RawPage:
    """Fetch raw HTML/XML politely (robots, throttle, SSRF guard). Not cached. Never raises."""
    page = RawPage(url=url)
    headers = {"User-Agent": user_agent(), "Accept": "text/html,application/xml,text/xml,*/*;q=0.5"}
    own = client is None
    client = client or httpx.AsyncClient(headers=headers, timeout=REQUEST_TIMEOUT)
    try:
        page.robots_allowed = await robots_allows(client, url)
        if page.robots_allowed is None:
            page.error = "robots_unavailable"
            return page
        if not page.robots_allowed:
            page.error = "robots_disallowed"
            return page
        resp = await _get(client, url)
        page.status_code = resp.status_code
        page.html = resp.content[: MAX_BYTES * 10].decode(resp.encoding or "utf-8", "replace")
    except PermissionError:
        page.error = "non_public_host"
    except httpx.TimeoutException:
        page.error = "timeout"
    except Exception as exc:  # noqa: BLE001
        page.error = type(exc).__name__[:100]
    finally:
        if own:
            await client.aclose()
    return page


def crawler_client() -> httpx.AsyncClient:
    """Shared client for many polite fetches (caller closes it)."""
    return httpx.AsyncClient(
        headers={"User-Agent": user_agent(), "Accept": "text/html,application/xml,*/*;q=0.5"},
        timeout=REQUEST_TIMEOUT,
    )


_META_TAG = re.compile(r"<meta\b[^>]*>", re.I)
_CONTENT_URL = re.compile(r"""content\s*=\s*["']?\s*\d*\s*;?\s*url\s*=\s*['"]?([^"'>\s]+)""", re.I)
_JS_REDIRECT = re.compile(r"""(?:window\.)?location(?:\.href)?\s*(?:=|\.replace\(|\.assign\()\s*["']([^"']+)["']""")


def redirect_target(html: str, base_url: str) -> str | None:
    """Where a tiny "Redirecting..." page sends visitors (meta refresh or a one-line script), if anywhere."""
    head = html[:20_000]
    for tag in _META_TAG.findall(head):
        if "refresh" in tag.lower():
            m = _CONTENT_URL.search(tag)
            if m:
                return urljoin(base_url, unescape(m.group(1)))
    m = _JS_REDIRECT.search(head)
    return urljoin(base_url, m.group(1)) if m else None


# Results worth remembering for page_cache_ttl_hours. Timeouts, server errors and "robots.txt
# could not be read" are temporary: they are not cached, so the next run tries again.
_DEFINITE_ERRORS = {"robots_disallowed", "non_public_host"}


def _definite(error: str | None, status_code: int | None) -> bool:
    if error is None:
        return status_code is not None and status_code < 500
    return error in _DEFINITE_ERRORS


def _from_row(url: str, row: PageCache) -> FetchResult:
    return FetchResult(
        url=url,
        final_url=row.final_url,
        status_code=row.status_code,
        text=row.text or "",
        meta=row.meta or {},
        robots_allowed=row.robots_allowed,
        from_cache=True,
        error=row.error,
    )


def _store(session: Session, key: str, result: FetchResult) -> None:
    digest = hashlib.sha256(result.text.encode()).hexdigest() if result.text else None
    row = session.get(PageCache, key) or PageCache(url_normalized=key)
    row.final_url = result.final_url
    row.status_code = result.status_code
    row.content_hash = digest
    row.text = result.text or None
    row.meta = result.meta or None
    row.robots_allowed = result.robots_allowed
    row.error = result.error
    row.fetched_at = datetime.now(timezone.utc)
    session.merge(row)
    session.commit()


def _html_of(resp: httpx.Response) -> tuple[str | None, str]:
    ctype = resp.headers.get("content-type", "")
    if "html" in ctype or "text" in ctype or not ctype:
        return resp.content[:MAX_BYTES].decode(resp.encoding or "utf-8", "replace"), ctype
    return None, ctype


def _cache_get(key: str, url: str, ttl_hours: float) -> FetchResult | None:
    with Session(get_engine()) as session:
        row = session.get(PageCache, key)
        if row is not None:
            age = datetime.now(timezone.utc) - row.fetched_at
            if age < timedelta(hours=ttl_hours) and _definite(row.error, row.status_code):
                return _from_row(url, row)
    return None


def _cache_put(key: str, result: FetchResult) -> None:
    with Session(get_engine()) as session:
        _store(session, key, result)


async def fetch_page(url: str, *, use_cache: bool = True) -> FetchResult:
    """Fetch a page politely. Never raises; failures are reported on the result."""
    settings = get_settings()
    key = normalize_website_url(url) or url

    if use_cache:
        cached = await run_db(_cache_get, key, url, settings.page_cache_ttl_hours)
        if cached is not None:
            return cached

    result = FetchResult(url=url)
    headers = {"User-Agent": user_agent(), "Accept": "text/html,application/xhtml+xml"}
    try:
        async with httpx.AsyncClient(headers=headers, timeout=REQUEST_TIMEOUT) as client:
            allowed = await robots_allows(client, url)
            result.robots_allowed = allowed
            if allowed is None:
                result.error = "robots_unavailable"
            elif not allowed:
                result.error = "robots_disallowed"
            else:
                resp = await _get(client, url)
                html, ctype = _html_of(resp)
                if html is not None and len(html) < 5_000:
                    # A tiny "Redirecting..." page (docs sites, GitHub Pages): follow it once,
                    # with the same robots, throttle and SSRF checks as any page.
                    target = redirect_target(html, str(resp.url))
                    if target and urlparse(target).scheme in ("http", "https") and target != str(resp.url):
                        if await robots_allows(client, target):
                            resp = await _get(client, target)
                            html, ctype = _html_of(resp)
                result.status_code = resp.status_code
                result.final_url = str(resp.url)
                if html is not None:
                    result.text, result.meta = extract_page(html)
                    result.meta.update(extract_images(html, result.final_url or url))
    except PermissionError:
        result.error = "non_public_host"
    except httpx.TimeoutException:
        result.error = "timeout"
    except Exception as exc:  # noqa: BLE001
        logger.info("fetch failed for %s: %s", url, type(exc).__name__)
        result.error = type(exc).__name__[:100]

    if _definite(result.error, result.status_code):
        await run_db(_cache_put, key, result)
    return result
