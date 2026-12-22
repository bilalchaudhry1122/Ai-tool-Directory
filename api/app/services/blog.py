"""Blog robot: a news roundup for the keyword that has waited longest.

Steps: pick keyword -> find fresh news (services/news.py) -> read the articles (fetch_page,
robots.txt respected) -> AI writes an original roundup citing numbered sources -> checks
(`decide_post`) -> published / draft (waits for a person) / rejected (reason kept).

Every link in a post comes from the sources we actually read: the AI only cites numbers.
"""

from __future__ import annotations

import asyncio
import difflib
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.db.models.blog import BlogKeyword, BlogPost
from app.db.models.tool import Tool
from app.db.session import get_engine, run_db
from app.services import settings_store
from app.services.activity import log_activity
from app.services.blog_seo import SeoResult, auto_seo
from app.services.decision import copy_ratio
from app.services.fetcher import fetch_page
from app.services.llm import QuotaExhausted, ai_budget, all_providers_paused, generate_post, log_ai_call
from app.services.news import NewsItem, find_news, keyword_terms
from app.sources.url_normalize import normalize_website_url

logger = logging.getLogger("services.blog")

ACTOR = "blog robot"
MIN_SOURCES = 3            # fewer readable sources than this: no post
MAX_SOURCES = 6            # sources given to the AI
SOURCE_CHARS = 3500        # text per source in the prompt
MIN_TEXT = 500             # a readable source has at least this much text
MIN_POINTS = 3
MAX_COPY_REVIEW = 0.15     # same limit as tool listings: above this a person checks it
MAX_COPY_REJECT = 0.35
MIN_CONFIDENCE = 0.6
SIMILAR_TITLE = 0.8
RECENT_DAYS = 14
_URL_IN_TEXT = re.compile(r"https?://|www\.[a-z0-9-]+\.[a-z]", re.I)


# ---- pure helpers (tested) ---------------------------------------------------------------

def slugify(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return slug[:80].rstrip("-") or "post"


def post_text(draft: dict) -> str:
    parts = [draft.get("title", ""), draft.get("summary", ""), draft.get("intro", ""),
             draft.get("takeaway", "")]
    for p in draft.get("points") or []:
        parts += [p.get("heading", ""), p.get("body", "")]
    for q in draft.get("faq") or []:
        parts += [q.get("question", ""), q.get("answer", "")]
    return "\n".join(x for x in parts if x)


def decide_post(
    draft: dict,
    *,
    keyword: str,
    source_texts: dict[int, str],
    offered_slugs: list[str],
    recent_titles: list[str],
    auto_publish: bool,
) -> tuple[str, list[str], dict, float]:
    """(outcome publish|review|reject, reasons, cleaned draft, copy ratio)."""
    clean = dict(draft)
    points = []
    for p in draft.get("points") or []:
        cited = sorted({n for n in (p.get("sources") or []) if n in source_texts})
        if cited and (p.get("body") or "").strip():
            points.append({"heading": p.get("heading", "").strip(), "body": p["body"].strip(),
                           "sources": cited})
    clean["points"] = points
    clean["tools_to_try"] = [s for s in (draft.get("tools_to_try") or []) if s in offered_slugs][:4]
    text = post_text(clean)
    # Against all sources together, so copying a little from each one is caught too.
    copied = copy_ratio(text, "\n".join(source_texts.values()))
    cited_all = {n for p in points for n in p["sources"]}
    conf = float(draft.get("confidence") or 0)
    title = (draft.get("title") or "").strip()

    if not draft.get("on_topic") and conf >= MIN_CONFIDENCE:
        return "reject", [f"The news found was not really about '{keyword}'"], clean, copied
    if len(points) < MIN_POINTS:
        return "reject", [f"Fewer than {MIN_POINTS} news points could be traced to a source"], clean, copied
    if copied > MAX_COPY_REJECT:
        return "reject", [f"Too much wording copied from a source ({copied:.0%})"], clean, copied
    for old in recent_titles:
        if difflib.SequenceMatcher(None, title.lower(), old.lower()).ratio() >= SIMILAR_TITLE:
            return "reject", [f"Too similar to a recent post: '{old[:80]}'"], clean, copied

    reasons = []
    if copied > MAX_COPY_REVIEW:
        reasons.append(f"Some wording is close to a source ({copied:.0%}); check it reads as our own")
    if len(cited_all) < 2:
        reasons.append("Based on a single source")
    if conf < MIN_CONFIDENCE:
        reasons.append(f"The AI was unsure the sources support a good roundup ({conf:.2f})")
    if not draft.get("on_topic"):
        reasons.append(f"The AI was unsure the news is about '{keyword}'")
    if _URL_IN_TEXT.search(text):
        reasons.append("The text contains a web address (links should come only from the sources)")
    terms = keyword_terms(keyword)
    head = f"{title} {draft.get('summary', '')} {draft.get('intro', '')}".lower()
    if terms and not any(t.rstrip("s") in head for t in terms):
        reasons.append(f"The title and intro do not mention '{keyword}'")
    if not title or len(title) > 120:
        reasons.append("The title is missing or too long")
    if reasons:
        return "review", reasons, clean, copied
    if not auto_publish:
        return "review", ["Auto-publish for the blog is off in Settings"], clean, copied
    return "publish", ["All checks passed: sources cited, original wording, on topic"], clean, copied


def build_prompt(keyword: str, sources: list[tuple[NewsItem, str]], tools: list[dict], today: str) -> str:
    lines = [f"Keyword: {keyword}", f"Today: {today}", "",
             "Write this week's news roundup about the keyword from these sources.", ""]
    for n, (item, text) in enumerate(sources, start=1):
        lines += [f"--- SOURCE {n} ---", f"Title: {item.title}", f"Site: {item.site}",
                  f"Date: {item.published_at.date().isoformat()}", f"Text: {text[:SOURCE_CHARS]}", ""]
    lines.append("--- TOOLS (from our directory; suggest only if relevant) ---")
    lines += [f"{t['slug']}: {t['name']} - {t['tagline'] or ''}" for t in tools] or ["(none)"]
    return "\n".join(lines)


# ---- database steps (run in the DB thread pool) -----------------------------------------

def _prepare(engine, keyword_id: str | None, force: bool):
    """("stop", summary) or ("go", keyword_id, keyword, settings, recent_titles, used_urls)."""
    with Session(engine) as session:
        settings = settings_store.get_all(session)
        if not settings["blog_enabled"] and not force:
            return ("stop", {"status": "off"})
        budget = ai_budget(session, settings, blog=True)
        if budget.status:
            return ("stop", {"status": budget.status})
        if all_providers_paused():
            return ("stop", {"status": "free_quota_used_up"})
        now = datetime.now(timezone.utc)
        today = now.replace(hour=0, minute=0, second=0, microsecond=0)
        made_today = session.query(func.count(BlogPost.id)).filter(
            BlogPost.kind == "news",
            BlogPost.created_at >= today, BlogPost.status.in_(("published", "draft"))
        ).scalar() or 0
        if made_today >= int(settings["blog_posts_per_day"]) and not force:
            return ("stop", {"status": "daily_post_limit", "posts_today": made_today})
        q = session.query(BlogKeyword).filter(BlogKeyword.kind == "news")
        if keyword_id:
            kw = q.filter(BlogKeyword.id == uuid.UUID(keyword_id)).one_or_none()
        else:
            kw = (q.filter(BlogKeyword.enabled.is_(True))
                  .order_by(BlogKeyword.last_run_at.asc().nullsfirst(), BlogKeyword.created_at).first())
        if kw is None:
            return ("stop", {"status": "no_keywords"})
        kw.last_run_at = now  # it goes to the back of the line whatever happens
        session.commit()
        recent = session.query(BlogPost.title, BlogPost.sources).filter(
            BlogPost.kind == "news", BlogPost.created_at >= now - timedelta(days=RECENT_DAYS), BlogPost.status != "rejected"
        ).all()
        titles = [t for t, _ in recent if t]
        used = {normalize_website_url(s["url"]) or s["url"] for _, srcs in recent for s in (srcs or [])}
        return ("go", str(kw.id), kw.keyword, settings, titles, used)


def _matching_tools(engine, keyword: str, limit: int = 8) -> list[dict]:
    """Our own live listings about the keyword (the only tools a post may link to)."""
    terms = keyword_terms(keyword)
    with Session(engine) as session:
        q = session.query(Tool.slug, Tool.name, Tool.tagline).filter(Tool.status == "published")
        for t in terms[:4]:
            like = f"%{t.rstrip('s')}%"
            q = q.filter(or_(Tool.name.ilike(like), Tool.tagline.ilike(like), Tool.description.ilike(like)))
        rows = q.order_by(func.coalesce(Tool.listed_at, Tool.published_at).desc().nullslast()).limit(limit).all()
        return [{"slug": s, "name": n, "tagline": tg} for s, n, tg in rows]


def publish_due(session: Session) -> int:
    """Scheduled posts whose time has come become "published" (the site already shows them
    from that moment; this keeps the admin lists and the activity log right)."""
    due = (session.query(BlogPost)
           .filter(BlogPost.status == "scheduled", BlogPost.published_at <= datetime.now(timezone.utc)).all())
    for p in due:
        p.status = "published"
        log_activity(session, actor="system", action="blog.publish", entity_type="blog_post",
                     entity_id=str(p.id), detail={"title": p.title, "scheduled": True})
    session.commit()
    return len(due)


def _publish_due_job() -> int:
    with Session(get_engine()) as session:
        return publish_due(session)


async def run_publish_due() -> dict:
    return {"published": await run_db(_publish_due_job)}


def slug_taken(session: Session, slug: str, *, exclude_id: uuid.UUID | None = None) -> bool:
    """True if a post uses this address now, or used it before (old links redirect there)."""
    q = session.query(BlogPost.id).filter(
        or_(BlogPost.slug == slug, BlogPost.old_slugs.contains([slug]))
    )
    if exclude_id is not None:
        q = q.filter(BlogPost.id != exclude_id)
    return q.first() is not None


def taken_keyphrases(session: Session, *, exclude_id: uuid.UUID | None = None) -> set[str]:
    """Focus keyphrases other posts already aim at (a post without one aims at its topic)."""
    q = session.query(func.coalesce(BlogPost.focus_keyword, BlogPost.keyword)).filter(
        BlogPost.status != "rejected", BlogPost.title.isnot(None))
    if exclude_id is not None:
        q = q.filter(BlogPost.id != exclude_id)
    return {k for (k,) in q.all() if k}


def seo_content(draft: dict) -> dict:
    """The parts of a draft that are stored as the post's text."""
    return {"intro": draft.get("intro", ""), "points": draft["points"],
            "takeaway": draft.get("takeaway", ""), "faq": draft.get("faq") or []}


def apply_seo(post: BlogPost, session: Session, seo: SeoResult) -> None:
    """Store the automatic SEO fields on a new robot post (the admin can change any of them)."""
    post.content = seo.content
    post.focus_keyword = seo.focus_keyword[:80] or post.focus_keyword
    post.seo_title = seo.seo_title[:120] or None
    post.meta_description = seo.meta_description[:320] or None
    post.related_keywords = seo.related_keywords
    post.tags = seo.tags
    if post.status != "rejected":
        post.slug = unique_slug(session, seo.slug)


def unique_slug(session: Session, title: str) -> str:
    base = slugify(title)
    slug, n = base, 2
    while slug_taken(session, slug):
        slug, n = f"{base[:76]}-{n}", n + 1
    return slug


def _save(engine, *, keyword_id: str, keyword: str, outcome: str, reasons: list[str],
          draft: dict | None = None, sources: list[dict] | None = None, copied: float = 0.0,
          ai=None, seo_input: dict | None = None) -> dict:
    status = {"publish": "published", "review": "draft", "reject": "rejected"}[outcome]
    now = datetime.now(timezone.utc)
    with Session(engine) as session:
        post = BlogPost(keyword_id=uuid.UUID(keyword_id), keyword=keyword, status=status,
                        sources=sources or [], focus_keyword=keyword[:80])
        if draft:
            post.title = draft["title"].strip()[:200]
            post.summary = (draft.get("summary") or "").strip()
            post.content = seo_content(draft)
            post.tool_slugs = draft.get("tools_to_try") or []
            if status != "rejected":
                post.slug = unique_slug(session, post.title)
        seo = None
        if draft and seo_input is not None and status != "rejected":
            seo = auto_seo(topic=keyword, title=post.title, summary=post.summary or "",
                           content=post.content, suggestions=draft, tool_count=len(post.tool_slugs),
                           taken=taken_keyphrases(session), **seo_input)
            apply_seo(post, session, seo)
        post.decision = {"outcome": outcome, "reasons": reasons, "automatic": True,
                         "copy_ratio": copied, "confidence": (draft or {}).get("confidence"),
                         "model": ai.model if ai else None, "decided_at": now.isoformat(),
                         **({"seo": seo.notes} if seo else {})}
        if status == "published":
            post.published_at = now
        session.add(post)
        session.flush()
        if ai is not None:
            log_ai_call(session, ai, candidate_id=None, task="blog")
        log_activity(session, actor=ACTOR, action=f"blog.{status}", entity_type="blog_post",
                     entity_id=str(post.id), detail={"keyword": keyword, "title": post.title,
                                                     "reasons": reasons})
        session.commit()
        return {"status": status, "post_id": str(post.id), "slug": post.slug, "keyword": keyword,
                "title": post.title, "reasons": reasons}


# ---- the run ------------------------------------------------------------------------------

async def _read_sources(items: list[NewsItem]) -> list[tuple[NewsItem, str]]:
    """Open the articles (robots.txt respected). Falls back to the feed's own text."""
    sem = asyncio.Semaphore(3)

    async def one(item: NewsItem) -> tuple[NewsItem, str] | None:
        async with sem:
            res = await fetch_page(item.url)
        text = res.text if res.ok and len(res.text) >= MIN_TEXT else ""
        if not text and len(item.summary) >= MIN_TEXT:
            text = item.summary  # the publisher's own feed text
        return (item, text) if text else None

    read = await asyncio.gather(*(one(i) for i in items))
    return [r for r in read if r is not None][:MAX_SOURCES]


async def write_post(keyword_id: str | None = None, *, force: bool = False) -> dict:
    engine = get_engine()
    prepared = await run_db(_prepare, engine, keyword_id, force)
    if prepared[0] == "stop":
        return prepared[1]
    _, kid, keyword, settings, recent_titles, used_urls = prepared

    items = await find_news(keyword, exclude_urls=used_urls)
    sources = await _read_sources(items)
    if len(sources) < MIN_SOURCES:
        return await run_db(_save, engine, keyword_id=kid, keyword=keyword, outcome="reject",
                            reasons=[f"Only {len(sources)} readable news sources about '{keyword}' "
                                     f"in the last two weeks (need {MIN_SOURCES})"])
    tools = await run_db(_matching_tools, engine, keyword)
    prompt = build_prompt(keyword, sources, tools, datetime.now(timezone.utc).date().isoformat())
    try:
        ai = await asyncio.to_thread(generate_post, prompt)
    except QuotaExhausted:
        return {"status": "free_quota_used_up", "keyword": keyword}
    except Exception as exc:  # noqa: BLE001
        logger.warning("blog AI failed for %s: %s", keyword, exc)
        return await run_db(_save, engine, keyword_id=kid, keyword=keyword, outcome="reject",
                            reasons=[f"The AI service failed ({type(exc).__name__}); it tries again later"])
    draft = ai.listing.model_dump()
    source_list = [item.as_source(n) for n, (item, _) in enumerate(sources, start=1)]
    texts = {n: text for n, (_, text) in enumerate(sources, start=1)}
    outcome, reasons, clean, copied = decide_post(
        draft, keyword=keyword, source_texts=texts, offered_slugs=[t["slug"] for t in tools],
        recent_titles=recent_titles, auto_publish=bool(settings["blog_auto_publish"]),
    )
    # Keep only the sources the post actually cites, renumbered in order.
    cited = sorted({n for p in clean["points"] for n in p["sources"]})
    renum = {old: new for new, old in enumerate(cited, start=1)}
    for p in clean["points"]:
        p["sources"] = [renum[n] for n in p["sources"]]
    kept = [dict(source_list[old - 1], n=new) for old, new in renum.items()]
    # Automatic SEO: links only to the tools the post recommends (the AI judged them relevant).
    chosen = [t for t in tools if t["slug"] in clean["tools_to_try"]]
    return await run_db(_save, engine, keyword_id=kid, keyword=keyword, outcome=outcome,
                        reasons=reasons, draft=clean, sources=kept or source_list, copied=copied, ai=ai,
                        seo_input={"tools": chosen})


LOCK_KEY = "lock:blog:write"
LOCK_SECONDS = 15 * 60


async def run_blog(keyword_id: str | None = None, *, force: bool = False) -> dict:
    """write_post, but never two at once (the cron and an admin 'Write now' can overlap)."""
    from app.queue.redis_client import get_redis

    token = uuid.uuid4().hex
    try:
        redis = get_redis()
        if not redis.set(LOCK_KEY, token, nx=True, ex=LOCK_SECONDS):
            return {"status": "already_running"}
    except Exception:  # noqa: BLE001 - no Redis: run anyway (local tests)
        redis = None
    try:
        return await write_post(keyword_id, force=force)
    finally:
        if redis is not None and redis.get(LOCK_KEY) == token:
            redis.delete(LOCK_KEY)
