"""Draft listings for tools waiting in the review queue because their website "could not be read".

Most of them are pages built by JavaScript: they load fine, but our reader (which does not run
JavaScript) sees only a few words. Their page title and the description they give search engines
usually still say what the tool is. From those few facts (plus the post where we found the tool)
the free AI drafts the "write the listing yourself" form, so the admin only checks and publishes.

Nothing is published here: the draft is kept in `candidate.decision["draft"]` and shown in the form.
"""

from __future__ import annotations

import asyncio
import html
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.db.models.candidate import Candidate
from app.db.models.constants import CATEGORY_SLUGS, PRICE_TYPES
from app.db.session import get_engine, run_db
from app.services.decision import copy_ratio
from app.services.fetcher import fetch_page
from app.services import settings_store
from app.services.llm import QuotaExhausted, ai_budget, all_providers_paused, generate_review_draft, log_ai_call

logger = logging.getLogger("services.review_draft")

MIN_FACTS = 40          # characters of real description needed before asking the AI
BATCH = 8               # drafts per background run (shares the free AI allowance)
RETRY_AFTER = timedelta(days=1)  # a failed draft is tried again the next day
_LISTED_ON = re.compile(r"^Listed on [^:]+:\s*https?://\S+\s*$", re.I)


def clean_post_text(raw: str) -> str:
    """The source post as plain text; empty when it only says where it was listed."""
    t = html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))
    t = re.sub(r"https?://\S+", "", t)
    t = " ".join(t.split())
    return "" if _LISTED_ON.match(raw or "") or len(t) < 20 else t[:2500]


def facts_for(name: str, url: str, title: str, meta_desc: str, page_text: str, post: str) -> str:
    """The facts the AI may use, labelled; empty parts left out."""
    parts = [f"Product name hint (may be noisy): {name}", f"Website: {url}"]
    if title:
        parts.append(f"Page title: {title}")
    if meta_desc:
        parts.append(f"Description the website gives search engines: {meta_desc}")
    if page_text and page_text.strip() not in (title.strip(), ""):
        parts.append(f"Visible page text: {page_text[:600]}")
    if post:
        parts.append(f"Post where we found the tool: {post}")
    return "\n".join(parts)


def enough_facts(title: str, meta_desc: str, post: str) -> bool:
    """A real description to write from (a bare name like "Rose" is not enough)."""
    return len(meta_desc) + len(post) >= MIN_FACTS or len(title.split()) >= 5


def clean_draft(data: dict) -> dict:
    tags = [t.strip().lower()[:30] for t in data.get("tags") or [] if t and t.strip()]
    return {
        "name": " ".join((data.get("name") or "").split())[:200],
        "tagline": " ".join((data.get("tagline") or "").split())[:200],
        "category": data.get("category") if data.get("category") in CATEGORY_SLUGS else "other",
        "price_type": data.get("price_type") if data.get("price_type") in PRICE_TYPES else "unknown",
        "description": (data.get("description") or "").strip()[:2000],
        "tags": list(dict.fromkeys(tags))[:6],
        "is_ai_tool": bool(data.get("is_ai_tool")),
        "confidence": round(float(data.get("confidence") or 0), 2),
    }


def _load(engine, cid: uuid.UUID) -> dict | None:
    with Session(engine) as session:
        c = session.get(Candidate, cid)
        if c is None:
            return None
        return {"name": c.name, "url": c.website_url, "raw": c.raw_text or "", "robots": c.robots_allowed,
                "open": c.tool_id is None and c.status != "rejected"}


def _store(engine, cid: uuid.UUID, *, draft: dict | None = None, error: str | None = None, ai=None) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    with Session(engine) as session:
        c = session.get(Candidate, cid)
        decision = dict(c.decision or {})
        if draft is not None:
            decision["draft"] = draft | {"made_at": now}
            decision.pop("draft_error", None)
        else:
            decision["draft_error"] = {"reason": error, "at": now}
        c.decision = decision  # a new dict, so the JSON column is saved
        if ai is not None:
            log_ai_call(session, ai, candidate_id=cid, task="review_draft")
        session.commit()
        return decision


async def draft_candidate(candidate_id: str | uuid.UUID) -> dict:
    """Write (or rewrite) the draft for one queued tool. Returns {"status", "draft"?, "reason"?}."""
    cid = uuid.UUID(str(candidate_id))
    engine = get_engine()
    snap = await run_db(_load, engine, cid)
    if snap is None:
        return {"status": "not_found"}
    if not snap["open"]:
        return {"status": "closed", "reason": "This tool is already listed or rejected"}
    title = meta_desc = page_text = ""
    if snap["robots"] is not False:  # the site allows reading it
        page = await fetch_page(snap["url"])
        if page.ok:
            title = (page.meta.get("title") or "").strip()
            meta_desc = (page.meta.get("meta_description") or "").strip()
            page_text = page.text or ""
    post = clean_post_text(snap["raw"])
    if not enough_facts(title, meta_desc, post):
        reason = "The website gives too little information to write from; open it and write the listing yourself"
        await run_db(_store, engine, cid, error=reason)
        return {"status": "too_little", "reason": reason}
    facts = facts_for(snap["name"], snap["url"], title, meta_desc, page_text, post)
    budget = await run_db(_budget, engine)
    if budget.status:
        return {"status": "budget", "reason": budget.reason}
    try:
        ai = await asyncio.to_thread(generate_review_draft, facts)
    except QuotaExhausted:
        return {"status": "quota", "reason": "The free AI allowance is used up until its daily reset"}
    except Exception as exc:  # noqa: BLE001
        logger.warning("review draft failed for %s: %s", cid, exc)
        reason = f"The AI service failed ({type(exc).__name__}); try again later"
        await run_db(_store, engine, cid, error=reason)
        return {"status": "error", "reason": reason}
    draft = clean_draft(ai.listing.model_dump())
    draft |= {"copy_ratio": round(copy_ratio(draft["description"], facts), 2), "model": ai.model,
              "from": [label for label, value in (("page title", title), ("search description", meta_desc),
                                                    ("source post", post)) if value]}
    await run_db(_store, engine, cid, draft=draft, ai=ai)
    return {"status": "ok", "draft": draft}


def _budget(engine):
    with Session(engine) as session:
        return ai_budget(session, settings_store.get_all(session))


def _waiting(engine, limit: int) -> list[uuid.UUID]:
    """Queued tools with no listing and no draft yet (or a failed draft from over a day ago)."""
    cutoff = (datetime.now(timezone.utc) - RETRY_AFTER).isoformat()
    with Session(engine) as session:
        rows = (session.query(Candidate.id, Candidate.decision)
                .filter(Candidate.status == "needs_review", Candidate.tool_id.is_(None))
                .order_by(Candidate.found_at.desc()).all())
    out = []
    for cid, d in rows:
        d = d or {}
        if d.get("draft") or (d.get("draft_error") and d["draft_error"].get("at", "") > cutoff):
            continue
        out.append(cid)
        if len(out) >= limit:
            break
    return out


async def draft_review_queue(limit: int = BATCH) -> dict:
    """Background job: draft a few queued tools per run, newest first; stops when the free AI rests."""
    engine = get_engine()
    if all_providers_paused():
        return {"status": "free_quota_used_up"}
    done = {"ok": 0, "too_little": 0, "error": 0}
    for cid in await run_db(_waiting, engine, limit):
        r = await draft_candidate(cid)
        if r["status"] == "quota":
            return done | {"status": "free_quota_used_up"}
        if r["status"] == "budget":
            return done | {"status": "budget_used_up", "reason": r["reason"]}
        if r["status"] in done:
            done[r["status"]] += 1
    return done | {"status": "ok"}
