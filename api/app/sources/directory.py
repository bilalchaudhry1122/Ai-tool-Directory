"""Directory sources (e.g. Futurepedia, AI Kendra) read via their public sitemaps.

For each directory tool page we have not processed before, we take ONLY the tool's
name and the link to the tool's own website (docs/scraping-rules.md rules 4 + 7).
Descriptions are never copied; Task C writes original ones from the tool's own site.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from html import unescape
from urllib.parse import urljoin, urlparse

from sqlalchemy import update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.db.models.candidate import Candidate
from app.db.models.source import Source
from app.db.models.source_item import SourceItem
from app.db.session import get_engine
from app.services.fetcher import crawler_client, fetch_html
from app.services.ingest import ingest_candidates
from app.sources.base import CandidateIn
from app.sources.url_normalize import normalize_website_url, strip_tracking

logger = logging.getLogger("sources.directory")

SOURCE_TYPE = "directory"
DEFAULT_PER_RUN = 40
MAX_SITEMAPS = 10
CHUNK = 50  # pages saved per batch
LOCK_SECONDS = 4 * 3600  # a full-site import at 2.5 s/page fits well inside this

# Never treat these as "the tool's website".
BLOCKED_HOSTS = (
    "twitter.com", "x.com", "facebook.com", "instagram.com", "linkedin.com", "youtube.com",
    "youtu.be", "tiktok.com", "discord.gg", "discord.com", "t.me", "reddit.com", "pinterest.com",
    "threads.net", "google.com", "googletagmanager.com", "hubspot.com", "cloudflare.com",
    "wa.me", "whatsapp.com", "bit.ly", "linktr.ee",
)
_LISTED_PREFIX = "Listed on {site}: "  # raw_text of a directory find = prefix + page URL
VISIT_WORDS = re.compile(r"\b(visit|website|try|open|get started|launch|go to)\b", re.I)

_LOC_RE = re.compile(r"<(url|sitemap)>\s*(.*?)</\1>", re.S | re.I)
_TAG_RE = re.compile(r"<[^>]+>")
_ANCHOR_RE = re.compile(r"<a\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", re.S | re.I)
_H1_RE = re.compile(r"<h1[^>]*>(.*?)</h1>", re.S | re.I)
_OG_TITLE_RE = re.compile(r"<meta[^>]+property=[\"']og:title[\"'][^>]+content=[\"']([^\"']*)", re.I)


@dataclass
class DirectoryConfig:
    site_name: str
    sitemaps: list[str]
    include: list[str]  # path prefixes; an item is prefix + exactly one more path segment
    per_run: int = DEFAULT_PER_RUN

    @classmethod
    def from_source(cls, source: Source) -> "DirectoryConfig":
        cfg = source.config or {}
        return cls(
            site_name=cfg.get("site_name") or source.name,
            sitemaps=list(cfg.get("sitemaps") or []),
            include=list(cfg.get("include") or []),
            per_run=int(cfg.get("per_run") or DEFAULT_PER_RUN),
        )


@dataclass
class DirectoryRunResult:
    source_key: str
    sitemap_items: int = 0
    already_processed: int = 0
    processed: int = 0
    found: int = 0
    no_link: int = 0
    blocked: int = 0
    errors: int = 0
    ingest: dict = field(default_factory=dict)
    status: str = "success"
    error_message: str | None = None

    def as_dict(self) -> dict:
        return dict(self.__dict__)


# ---- pure parsing -----------------------------------------------------------------

def parse_sitemap(xml: str) -> tuple[list[tuple[str, str | None]], list[str]]:
    """Return ([(page_url, lastmod)], [child_sitemap_urls])."""
    pages, children = [], []
    for kind, body in _LOC_RE.findall(xml):
        loc = re.search(r"<loc>\s*(.*?)\s*</loc>", body, re.S)
        if not loc:
            continue
        url = unescape(loc.group(1).strip())
        if kind.lower() == "sitemap":
            children.append(url)
        else:
            mod = re.search(r"<lastmod>\s*(.*?)\s*</lastmod>", body, re.S)
            pages.append((url, mod.group(1).strip() if mod else None))
    return pages, children


def parse_lastmod(value: str | None) -> datetime | None:
    """Sitemap <lastmod> ('2026-12-07' or '2026-12-07T12:02:01.142Z') -> aware datetime."""
    if not value:
        return None
    text = value.strip().replace("Z", "+00:00")
    try:
        when = datetime.fromisoformat(text)
    except ValueError:
        try:
            when = datetime.fromisoformat(text[:10])
        except ValueError:
            return None
    return when if when.tzinfo else when.replace(tzinfo=timezone.utc)


_OLDEST = datetime.min.replace(tzinfo=timezone.utc)


def newest_first(pages: list[tuple[str, str | None]]) -> list[tuple[str, str | None]]:
    """Order sitemap pages newest listing first; pages without a date go last."""
    return sorted(pages, key=lambda p: parse_lastmod(p[1]) or _OLDEST, reverse=True)


def is_item_url(url: str, include: list[str]) -> bool:
    path = urlparse(url).path
    for prefix in include:
        if path.startswith(prefix):
            rest = path[len(prefix):].strip("/")
            if rest and "/" not in rest and rest != "page":
                return True
    return False


def _host_blocked(host: str, own_host: str) -> bool:
    host = host.lower().removeprefix("www.")
    own = own_host.lower().removeprefix("www.")
    if host == own or host.endswith("." + own):
        return True
    return any(host == b or host.endswith("." + b) for b in BLOCKED_HOSTS)


def extract_tool(html: str, page_url: str) -> tuple[str | None, str | None]:
    """Return (tool name, tool website) from a directory tool page. Pure function."""
    h1 = _H1_RE.search(html)
    name = unescape(_TAG_RE.sub("", h1.group(1))).strip() if h1 else ""
    if not name:
        og = _OG_TITLE_RE.search(html)
        name = unescape(og.group(1)).split("|")[0].split(" - ")[0].strip() if og else ""
    name = re.sub(r"\s+", " ", name)[:200] or None

    own_host = urlparse(page_url).hostname or ""
    best, fallback = None, None
    for href, label in _ANCHOR_RE.findall(html):
        url = urljoin(page_url, unescape(href.strip()))
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            continue
        if _host_blocked(parsed.hostname, own_host):
            continue
        text = unescape(_TAG_RE.sub(" ", label))
        if VISIT_WORDS.search(text):
            best = url
            break
        fallback = fallback or url
    return name, best or fallback


# ---- network + persistence ---------------------------------------------------------

async def _sitemap_pages(client, cfg: DirectoryConfig) -> list[tuple[str, str | None]]:
    queue, seen, pages = list(cfg.sitemaps), set(), []
    while queue and len(seen) < MAX_SITEMAPS:
        url = queue.pop(0)
        if url in seen:
            continue
        seen.add(url)
        raw = await fetch_html(url, client)
        if raw.error or (raw.status_code or 500) >= 400:
            logger.warning("sitemap %s failed: %s %s", url, raw.error, raw.status_code)
            continue
        found, children = parse_sitemap(raw.html)
        pages.extend(found)
        queue.extend(children)
    return pages


async def poll_directory(source_key: str, *, per_run: int | None = None) -> DirectoryRunResult:
    result = DirectoryRunResult(source_key=source_key)
    engine = get_engine()
    with Session(engine) as session:
        source = session.query(Source).filter(Source.key == source_key).one_or_none()
        if source is None or source.type != SOURCE_TYPE:
            result.status, result.error_message = "error", f"Unknown directory source: {source_key}"
            return result
        if not source.enabled:
            result.status, result.error_message = "error", f"Source disabled: {source_key}"
            return result
        cfg = DirectoryConfig.from_source(source)
        source_id = source.id
        done = {
            row[0]
            for row in session.query(SourceItem.item_url).filter(SourceItem.source_id == source_id)
        }

    lock = _acquire_lock(source_key)
    if lock is False:
        result.status, result.error_message = "busy", "Another run is already reading this site"
        return result
    try:
        async with crawler_client() as client:
            pages = [(u, m) for u, m in await _sitemap_pages(client, cfg) if is_item_url(u, cfg.include)]
            result.sitemap_items = len(pages)
            result.already_processed = sum(1 for u, _ in pages if u in done)
            _fill_listed_at(engine, source_id, cfg.site_name, pages)
            # Newest listings on the directory first, then older ones on later runs.
            todo = newest_first([(u, m) for u, m in pages if u not in done])[: per_run or cfg.per_run]
            # Save every CHUNK pages so a long run never loses its progress.
            for start in range(0, len(todo), CHUNK):
                await _process_chunk(client, todo[start:start + CHUNK], cfg, source_id,
                                     source_key, result, engine)
                if result.status == "error":
                    break
    finally:
        _release_lock(source_key, lock)
    return result


async def _process_chunk(client, chunk, cfg: DirectoryConfig, source_id, source_key: str,
                         result: DirectoryRunResult, engine) -> None:
    records: list[dict] = []
    candidates: list[CandidateIn] = []
    now = datetime.now(timezone.utc)
    for page_url, lastmod in chunk:
        raw = await fetch_html(page_url, client)
        rec = {"source_id": source_id, "item_url": page_url, "tool_url": None, "tool_name": None}
        if raw.error == "robots_disallowed":
            rec["status"] = "blocked"
            result.blocked += 1
        elif raw.status_code in (404, 410):  # page removed: remember it, never retry
            rec["status"] = "gone"
            result.no_link += 1
        elif raw.error or (raw.status_code or 500) >= 400:
            rec["status"] = "error"
            result.errors += 1
        else:
            name, link = extract_tool(raw.html, page_url)
            link = strip_tracking(link) if link else None
            if link and normalize_website_url(link):
                rec.update(status="found", tool_url=link, tool_name=name)
                result.found += 1
                candidates.append(
                    CandidateIn(
                        name=name or link,
                        website_url=link,
                        raw_text=f"{_LISTED_PREFIX.format(site=cfg.site_name)}{page_url}",
                        source_key=source_key,
                        found_at=now,
                        listed_at=parse_lastmod(lastmod) or now,
                    )
                )
            else:
                rec["status"] = "no_link"
                result.no_link += 1
        records.append(rec)
        result.processed += 1

    if candidates:
        ingest = ingest_candidates(candidates, source_key=source_key)
        for k, v in ingest.as_dict().items():  # running totals across chunks
            if isinstance(v, int) and not isinstance(v, bool):
                result.ingest[k] = result.ingest.get(k, 0) + v
        if ingest.status != "success":
            # Keep found pages unrecorded so the next run retries them.
            records = [r for r in records if r["status"] != "found"]
            result.status, result.error_message = "error", ingest.error_message

    # Transient fetch errors are retried next run; everything else is remembered.
    records = [r for r in records if r["status"] != "error"]
    if records:
        with Session(engine) as session:
            session.execute(
                insert(SourceItem).values(records).on_conflict_do_nothing(
                    constraint="uq_source_items_url"
                )
            )
            session.commit()


def _fill_listed_at(engine, source_id, site_name: str, pages: list[tuple[str, str | None]]) -> None:
    """Give finds saved before listed_at existed their directory date (one-off per row)."""
    prefix = _LISTED_PREFIX.format(site=site_name)
    with Session(engine) as session:
        rows = (
            session.query(Candidate.id, Candidate.raw_text)
            .filter(Candidate.source_id == source_id, Candidate.listed_at.is_(None))
            .all()
        )
        if not rows:
            return
        dates = {u: parse_lastmod(m) for u, m in pages}
        updates = []
        for cid, raw in rows:
            page = raw[len(prefix):].strip() if raw and raw.startswith(prefix) else None
            when = dates.get(page) if page else None
            if when:
                updates.append({"id": cid, "listed_at": when})
        if updates:
            session.execute(update(Candidate), updates)
            session.commit()
            logger.info("set listed_at on %s earlier finds from %s", len(updates), site_name)


def _acquire_lock(source_key: str):
    """Redis lock so two runs never read the same site at once (would double the request rate).
    Returns a token, False if another run holds it, or None if Redis is unavailable."""
    import secrets

    try:
        from app.queue.redis_client import get_redis

        token = secrets.token_hex(8)
        if get_redis().set(f"lock:directory:{source_key}", token, nx=True, ex=LOCK_SECONDS):
            return token
        return False
    except Exception:  # noqa: BLE001 — no Redis: run without the lock
        logger.warning("directory lock unavailable for %s; continuing without it", source_key)
        return None


def _release_lock(source_key: str, token) -> None:
    if not token:
        return
    try:
        from app.queue.redis_client import get_redis

        r = get_redis()
        key = f"lock:directory:{source_key}"
        if r.get(key) == token:
            r.delete(key)
    except Exception:  # noqa: BLE001
        pass


def directory_progress(session: Session, source_id) -> dict:
    """How many directory pages are done, by outcome (for the admin Sources page)."""
    from sqlalchemy import func

    rows = (
        session.query(SourceItem.status, func.count())
        .filter(SourceItem.source_id == source_id)
        .group_by(SourceItem.status)
        .all()
    )
    return {status: count for status, count in rows}
