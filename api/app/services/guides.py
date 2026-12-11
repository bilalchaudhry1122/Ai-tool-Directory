"""Guide robot: a buyer's guide for the guide topic that has waited longest (shown on /blog).

Steps: pick topic -> our own live listings that match it -> AI writes an original guide that
names only those tools -> checks (`decide_guide`) -> published / draft / rejected (reason kept).

No outside web pages: every fact comes from listings we already checked, and every tool a guide
mentions links to its listing page.
"""

from __future__ import annotations

import asyncio
import difflib
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import case, func, not_, or_
from sqlalchemy.orm import Session

from app.api.public import PUBLISHED
from app.db.models.blog import BlogKeyword, BlogPost
from app.db.models.tool import Tool
from app.db.session import get_engine, run_db
from app.services import settings_store
from app.services.activity import log_activity
from app.services.blog import _URL_IN_TEXT, post_text, unique_slug
from app.services.decision import copy_ratio
from app.services.llm import QuotaExhausted, all_providers_paused, generate_guide, log_ai_call, spent_today
from app.services.news import keyword_terms

logger = logging.getLogger("services.guides")

ACTOR = "guide robot"
KIND = "guide"
GUIDES_PER_DAY = 1
MIN_TOOLS = 3          # fewer matching listings than this: no guide
MAX_TOOLS = 12         # listings given to the AI
MIN_SECTIONS = 3
MIN_TOOLS_USED = 3
MAX_COPY_REVIEW = 0.15
MAX_COPY_REJECT = 0.35
MIN_CONFIDENCE = 0.6
SIMILAR_TITLE = 0.8
RECENT_DAYS = 60
FREE_WORDS = {"free", "freemium", "open-source", "opensource"}
FREE_PRICES = ("free", "freemium", "open-source")
# Topic words -> our category (first match wins; same order as the website's topic colours).
CATEGORY_STEMS = [
    (r"\b(video|film|animat)", "video"),
    (r"\b(cod|program|develop)", "coding"),
    (r"\b(image|photo|art\b|design|logo|avatar)", "image-generation"),
    (r"\b(audio|voice|music|speech|podcast)", "audio"),
    (r"\b(writ|copy|essay|content)", "writing"),
    (r"\b(market|seo\b|ads?\b|social)", "marketing"),
    (r"\b(financ|money|trading|invest|account)", "finance"),
    (r"\b(chat|assistant|bot)", "chatbots"),
    (r"\b(agent|automat|productiv|workflow)", "productivity"),
]
# Never in a guide, whatever the topic.
EXCLUDE_WORDS = ("nsfw", "uncensored", "adult", "porn", "casino", "gambling")


# ---- pure helpers (tested) ---------------------------------------------------------------

def topic_filter(topic: str) -> tuple[list[str], bool]:
    """(search words, free-only?) for a topic: 'Free AI image generators' -> (['image', 'generator'], True)."""
    terms = keyword_terms(topic)
    free = any(t in FREE_WORDS for t in terms)
    words = [t.rstrip("s") for t in terms if t not in FREE_WORDS and t not in {"best", "top", "tool", "tools"}]
    return words, free


def topic_category(topic: str) -> str | None:
    """'AI coding assistants' -> 'coding'; None when no category fits."""
    for pattern, cat in CATEGORY_STEMS:
        if re.search(pattern, topic, re.I):
            return cat
    return None


def decide_guide(draft: dict, *, topic: str, tool_texts: dict[str, str], recent_titles: list[str],
                 auto_publish: bool) -> tuple[str, list[str], dict, float]:
    """(outcome publish|review|reject, reasons, cleaned draft, copy ratio)."""
    clean = dict(draft)
    sections = []
    for p in draft.get("points") or []:
        tools = [s for s in dict.fromkeys(p.get("tools") or []) if s in tool_texts][:3]
        if (p.get("body") or "").strip():
            sections.append({"heading": (p.get("heading") or "").strip(), "body": p["body"].strip(),
                             "tools": tools})
    clean["points"] = sections
    used = list(dict.fromkeys(s for p in sections for s in p["tools"]))
    clean["tools_to_try"] = used
    text = post_text(clean)
    copied = copy_ratio(text, "\n".join(tool_texts.values()))
    conf = float(draft.get("confidence") or 0)
    title = (draft.get("title") or "").strip()

    if not draft.get("on_topic") and conf >= MIN_CONFIDENCE:
        return "reject", [f"Our listings do not really cover '{topic}'"], clean, copied
    if len(sections) < MIN_SECTIONS:
        return "reject", [f"Fewer than {MIN_SECTIONS} sections were written"], clean, copied
    if len(used) < MIN_TOOLS_USED:
        return "reject", [f"Fewer than {MIN_TOOLS_USED} of our listed tools are covered"], clean, copied
    if copied > MAX_COPY_REJECT:
        return "reject", [f"Too much wording copied from the listings ({copied:.0%})"], clean, copied
    for old in recent_titles:
        if difflib.SequenceMatcher(None, title.lower(), old.lower()).ratio() >= SIMILAR_TITLE:
            return "reject", [f"Too similar to a recent guide: '{old[:80]}'"], clean, copied

    reasons = []
    if copied > MAX_COPY_REVIEW:
        reasons.append(f"Some wording is close to the listings ({copied:.0%}); check it reads as our own")
    if conf < MIN_CONFIDENCE:
        reasons.append(f"The AI was unsure the listings support a good guide ({conf:.2f})")
    if not draft.get("on_topic"):
        reasons.append(f"The AI was unsure the tools fit '{topic}'")
    if _URL_IN_TEXT.search(text):
        reasons.append("The text contains a web address (tools are linked from their listings)")
    if any(not p["tools"] for p in sections):
        reasons.append("A section names none of our listed tools")
    if not title or len(title) > 120:
        reasons.append("The title is missing or too long")
    if reasons:
        return "review", reasons, clean, copied
    if not auto_publish:
        return "review", ["Auto-publish for the blog is off in Settings"], clean, copied
    return "publish", ["All checks passed: only listed tools, original wording, on topic"], clean, copied


def tool_brief(t: Tool) -> str:
    """One tool as the AI sees it (also what copied wording is measured against)."""
    d = t.details or {}
    def text(item) -> str:  # features are {"title", "detail"}; older listings use plain strings
        if isinstance(item, dict):
            return ": ".join(str(v) for v in (item.get("title"), item.get("detail")) if v)
        return str(item)

    feats = "; ".join(text(f) for f in (d.get("key_features") or [])[:5])
    who = ", ".join(text(a) for a in (d.get("audience") or [])[:4])
    return "\n".join(x for x in [
        f"slug: {t.slug}", f"name: {t.name}", f"price: {t.price_type or 'unknown'}",
        f"pricing: {d.get('pricing_summary') or ''}", f"what it is: {t.tagline or ''}",
        f"description: {(t.description or '')[:700]}",
        f"key features: {feats}" if feats else "", f"made for: {who}" if who else "",
    ] if x)


def build_prompt(topic: str, briefs: list[str], today: str) -> str:
    tools = "\n\n".join(briefs)
    return (f"Today is {today}. Write a guide for the topic: {topic}\n"
            f"Help a non-expert understand the options and choose. Group the tools into sections by "
            f"use case or type, and say plainly what each tool is good for and what it costs, "
            f"using only the TOOLS data.\n\nTOOLS:\n{tools}")


# ---- the run ------------------------------------------------------------------------------

def _prepare(engine, keyword_id: str | None, force: bool):
    with Session(engine) as session:
        settings = settings_store.get_all(session)
        if not settings["blog_enabled"] and not force:
            return ("stop", {"status": "off"})
        if float(settings["daily_ai_cap_usd"]) - spent_today(session) <= 0:
            return ("stop", {"status": "daily_cap_reached"})
        if all_providers_paused():
            return ("stop", {"status": "free_quota_used_up"})
        now = datetime.now(timezone.utc)
        today = now.replace(hour=0, minute=0, second=0, microsecond=0)
        made_today = session.query(func.count(BlogPost.id)).filter(
            BlogPost.kind == KIND, BlogPost.created_at >= today, BlogPost.status.in_(("published", "draft"))
        ).scalar() or 0
        if made_today >= GUIDES_PER_DAY and not force:
            return ("stop", {"status": "daily_guide_limit", "guides_today": made_today})
        q = session.query(BlogKeyword).filter(BlogKeyword.kind == KIND)
        if keyword_id:
            kw = q.filter(BlogKeyword.id == uuid.UUID(keyword_id)).one_or_none()
        else:
            kw = (q.filter(BlogKeyword.enabled.is_(True))
                  .order_by(BlogKeyword.last_run_at.asc().nullsfirst(), BlogKeyword.created_at).first())
        if kw is None:
            return ("stop", {"status": "no_guide_topics"})
        kw.last_run_at = now
        session.commit()
        titles = [t for (t,) in session.query(BlogPost.title).filter(
            BlogPost.kind == KIND, BlogPost.created_at >= now - timedelta(days=RECENT_DAYS),
            BlogPost.status != "rejected") if t]
        return ("go", str(kw.id), kw.keyword, settings, titles)


def matching_tools(engine, topic: str, limit: int = MAX_TOOLS) -> list[Tool]:
    """Our live listings in the topic's category, those mentioning more topic words first.
    Without a category, every topic word must appear. Adult/gambling listings never qualify."""
    words, free = topic_filter(topic)
    cat = topic_category(topic)
    with Session(engine) as session:
        q = session.query(Tool).filter(PUBLISHED, Tool.slug.isnot(None))
        for bad in EXCLUDE_WORDS:
            like = f"%{bad}%"
            q = q.filter(not_(or_(Tool.name.ilike(like), Tool.tagline.ilike(like),
                                  func.coalesce(Tool.description, "").ilike(like))))
        if free:
            q = q.filter(Tool.price_type.in_(FREE_PRICES))
        hits = [or_(Tool.name.ilike(f"%{w}%"), Tool.tagline.ilike(f"%{w}%"), Tool.description.ilike(f"%{w}%"))
                for w in words[:4]]
        if cat:
            q = q.filter(Tool.category == cat)
            score = sum((case((h, 1), else_=0) for h in hits), start=0) if hits else None
        else:
            for h in hits:
                q = q.filter(h)
            score = None
        order = ([score.desc()] if score is not None else []) + [
            Tool.trust_score.desc().nullslast(),
            func.coalesce(Tool.listed_at, Tool.published_at).desc().nullslast()]
        rows = q.order_by(*order).limit(limit).all()
        session.expunge_all()
        return rows


def _save(engine, *, keyword_id: str, topic: str, outcome: str, reasons: list[str],
          draft: dict | None = None, copied: float = 0.0, ai=None, actor: str = ACTOR,
          model_note: str | None = None) -> dict:
    status = {"publish": "published", "review": "draft", "reject": "rejected"}[outcome]
    now = datetime.now(timezone.utc)
    with Session(engine) as session:
        post = BlogPost(kind=KIND, keyword_id=uuid.UUID(keyword_id), keyword=topic, status=status, sources=[],
                        focus_keyword=topic[:80])
        if draft:
            post.title = draft["title"].strip()[:200]
            post.summary = (draft.get("summary") or "").strip()
            post.content = {"intro": draft.get("intro", ""), "points": draft["points"],
                            "takeaway": draft.get("takeaway", ""), "faq": draft.get("faq") or []}
            post.tool_slugs = draft.get("tools_to_try") or []
            if status != "rejected":
                post.slug = unique_slug(session, post.title)
        post.decision = {"outcome": outcome, "reasons": reasons, "automatic": ai is not None,
                         "copy_ratio": copied, "confidence": (draft or {}).get("confidence"),
                         "model": ai.model if ai else model_note, "decided_at": now.isoformat()}
        if status == "published":
            post.published_at = now
        session.add(post)
        session.flush()
        if ai is not None:
            log_ai_call(session, ai, candidate_id=None, task="guide")
        log_activity(session, actor=actor, action=f"blog.guide_{status}", entity_type="blog_post",
                     entity_id=str(post.id), detail={"topic": topic, "title": post.title, "reasons": reasons})
        session.commit()
        return {"status": status, "post_id": str(post.id), "slug": post.slug, "topic": topic,
                "title": post.title, "reasons": reasons}


async def write_guide(keyword_id: str | None = None, *, force: bool = False) -> dict:
    engine = get_engine()
    prepared = await run_db(_prepare, engine, keyword_id, force)
    if prepared[0] == "stop":
        return prepared[1]
    _, kid, topic, settings, recent_titles = prepared

    tools = await run_db(matching_tools, engine, topic)
    if len(tools) < MIN_TOOLS:
        return await run_db(_save, engine, keyword_id=kid, topic=topic, outcome="reject",
                            reasons=[f"Only {len(tools)} of our live listings fit '{topic}' (need {MIN_TOOLS})"])
    briefs = {t.slug: tool_brief(t) for t in tools}
    prompt = build_prompt(topic, list(briefs.values()), datetime.now(timezone.utc).date().isoformat())
    try:
        ai = await asyncio.to_thread(generate_guide, prompt)
    except QuotaExhausted:
        return {"status": "free_quota_used_up", "topic": topic}
    except Exception as exc:  # noqa: BLE001
        logger.warning("guide AI failed for %s: %s", topic, exc)
        return await run_db(_save, engine, keyword_id=kid, topic=topic, outcome="reject",
                            reasons=[f"The AI service failed ({type(exc).__name__}); it tries again later"])
    outcome, reasons, clean, copied = decide_guide(
        ai.listing.model_dump(), topic=topic, tool_texts=briefs, recent_titles=recent_titles,
        auto_publish=bool(settings["blog_auto_publish"]),
    )
    return await run_db(_save, engine, keyword_id=kid, topic=topic, outcome=outcome, reasons=reasons,
                        draft=clean, copied=copied, ai=ai)


LOCK_KEY = "lock:blog:guide"
LOCK_SECONDS = 10 * 60


async def run_guide(keyword_id: str | None = None, *, force: bool = False) -> dict:
    """write_guide, but never two at once."""
    from app.queue.redis_client import get_redis

    token = uuid.uuid4().hex
    try:
        redis = get_redis()
        if not redis.set(LOCK_KEY, token, nx=True, ex=LOCK_SECONDS):
            return {"status": "already_running"}
    except Exception:  # noqa: BLE001 - no Redis: run anyway (local tests)
        redis = None
    try:
        return await write_guide(keyword_id, force=force)
    finally:
        if redis is not None and redis.get(LOCK_KEY) == token:
            redis.delete(LOCK_KEY)
