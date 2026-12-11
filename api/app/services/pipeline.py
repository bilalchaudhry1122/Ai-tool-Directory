"""AI listing pipeline: read the tool's own website -> AI draft -> decision -> tool row.

Every step is recorded in `pipeline_runs`, every model call in `ai_calls`, and the final
decision (with reasons) on the candidate, so the admin can see exactly what happened.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin

from sqlalchemy import case, func, update
from sqlalchemy.orm import Session

from app.db.models.candidate import Candidate
from app.db.models.constants import CATEGORY_SLUGS, PRICE_TYPES
from app.db.models.pipeline_run import PipelineRun
from app.db.models.source import Source
from app.db.models.tool import Tool
from app.db.session import get_engine, run_db
from app.services import settings_store
from app.services.activity import log_activity
from app.services.decision import copy_ratio, decide
from app.services.fetcher import fetch_page
from app.services.llm import (
    QuotaExhausted,
    all_providers_paused,
    generate_listing,
    log_ai_call,
    spent_today,
)
from app.services.publishing import DuplicateToolError, PublishError, create_tool_from_candidate
from app.services.same_tool import dedupe_key, find_duplicate_tool
from app.services.trust import is_temporary_failure

logger = logging.getLogger("services.pipeline")

PAGE_CHARS = 9000
PRICING_CHARS = 3000
ITEM_TIMEOUT_S = 240  # one tool may not hold up a batch for longer than this
MAX_AI_FAILURES = 3  # AI errors before a tool is handed to the review queue instead
MAX_BUSY_RETRIES = 10  # when the AI only said "busy / overloaded" (503), not a real error
MAX_FETCH_RETRIES = 3  # website temporarily unreadable (timeout, server error, robots.txt down)
CLAIMED = "running"  # pipeline_status while a run owns the candidate
STALE_CLAIM = timedelta(minutes=30)  # longer than any run (19 min), so only crashed runs


def _run(session: Session, cid: uuid.UUID, step: str, status: str, *, output=None, error=None,
         started: datetime) -> None:
    session.add(PipelineRun(
        candidate_id=cid, step=step, status=status, output_summary=output,
        error_message=error, started_at=started, finished_at=datetime.now(timezone.utc),
    ))


def _ai_busy(exc: BaseException) -> bool:
    """True when every model only answered 'busy / overloaded / try later' (HTTP 5xx)."""
    seen: BaseException | None = exc
    while seen is not None:
        text = f"{type(seen).__name__} {seen}"
        if any(w in text for w in ("ServerError", "503", "UNAVAILABLE", "overloaded", "502", "504")):
            return True
        seen = seen.__cause__
    return False


def _duplicate_reason(session: Session, cand: Candidate) -> str | None:
    """Why this find must not become a listing (already listed / already handled), or None."""
    dup = find_duplicate_tool(session, cand.website_url, cand.name, exclude_id=cand.tool_id)
    if dup is not None:
        return f"Duplicate of existing listing '{dup.name}'"
    key = cand.dedupe_key or dedupe_key(cand.website_url)
    if key and cand.tool_id is None:  # a find that already owns a listing is never blocked
        earlier = (
            session.query(Candidate.name)
            .filter(Candidate.dedupe_key == key, Candidate.id != cand.id,
                    (Candidate.status != "candidate") | (Candidate.pipeline_status == "done"))
            .first()
        )
        if earlier is not None:
            return f"Same tool as an earlier find ('{earlier.name[:80]}') that was already handled"
    return None


def build_prompt(name: str, url: str, title: str, meta_desc: str, text: str, pricing: str) -> str:
    parts = [
        f"Product name hint (may be noisy): {name}",
        f"Website: {url}",
        f"Page title: {title}",
        f"Meta description: {meta_desc}",
        "--- WEBSITE TEXT (facts only; do not copy wording) ---",
        text[:PAGE_CHARS],
    ]
    if pricing:
        parts += ["--- PRICING PAGE TEXT ---", pricing[:PRICING_CHARS]]
    return "\n".join(parts)


def clean_listing(data: dict) -> dict:
    """Coerce AI output into our closed lists and sane sizes."""
    if data.get("category") not in CATEGORY_SLUGS:
        data["category"] = "other"
    if data.get("price_type") not in PRICE_TYPES:
        data["price_type"] = "unknown"
    data["tagline"] = (data.get("tagline") or "").strip()[:200]
    data["tags"] = [t.strip().lower()[:30] for t in data.get("tags") or [] if t.strip()][:6]
    data["key_features"] = (data.get("key_features") or [])[:6]
    data["use_cases"] = (data.get("use_cases") or [])[:5]
    data["audience"] = (data.get("audience") or [])[:5]
    data["faq"] = (data.get("faq") or [])[:4]
    data["confidence"] = max(0.0, min(1.0, float(data.get("confidence") or 0)))
    return data


def _start(engine, cid: uuid.UUID, force: bool, started: datetime):
    """First database step: ("done", summary) when nothing more is needed, else ("go", snap, settings)."""
    with Session(engine) as session:
        cand = session.get(Candidate, cid)
        if cand is None:
            return ("done", {"outcome": "missing"})
        if cand.tool_id is not None and not force:
            return ("done", {"outcome": "skipped", "reasons": ["Already has a listing"]})
        settings = settings_store.get_all(session)
        # Cheap duplicate check first, so a tool we already list never costs an AI call.
        dup_reason = _duplicate_reason(session, cand)
        if dup_reason:
            summary = {
                "outcome": "reject", "automatic": True,
                "reasons": [dup_reason],
                "copy_ratio": 0.0, "trust_score": cand.trust_score, "ai_confidence": None,
                "model": None, "decided_at": started.isoformat(),
            }
            cand.status, cand.decision = "rejected", summary
            cand.pipeline_status, cand.pipeline_at = "done", started
            _run(session, cid, "decide", "success", output=summary, started=started)
            session.commit()
            return ("done", summary)
        snap = dict(
            name=cand.name, url=cand.website_url, trust_status=cand.trust_status,
            trust_score=cand.trust_score, robots=cand.robots_allowed,
            source=(session.get(Source, cand.source_id).name if cand.source_id else None),
        )
        return ("go", snap, settings)


def _log_step(engine, cid: uuid.UUID, step: str, status: str, *, started: datetime, output=None,
              error=None, ai=None) -> None:
    with Session(engine) as session:
        if ai is not None:
            log_ai_call(session, ai, candidate_id=cid)
        _run(session, cid, step, status, output=output, error=error, started=started)
        session.commit()


def _schedule_retry(engine, cid: uuid.UUID, counter: str, allowed: int, reason: str,
                    trust_score: float | None) -> bool:
    """Count a temporary failure; True if the tool goes back in line for another try."""
    with Session(engine) as session:
        cand = session.get(Candidate, cid)
        failures = int((cand.decision or {}).get(counter, 0)) + 1
        if failures >= allowed:
            return False
        cand.decision = {
            "outcome": "retry", "automatic": True, counter: failures,
            "reasons": [f"{reason}; retry {failures} of {allowed - 1} on the next run"],
            "copy_ratio": 0.0, "trust_score": trust_score, "ai_confidence": None,
            "model": None, "decided_at": datetime.now(timezone.utc).isoformat(),
        }
        cand.pipeline_status = None
        cand.pipeline_at = datetime.now(timezone.utc)
        session.commit()
        return True


def _finish(engine, cid: uuid.UUID, verdict, summary: dict, listing: dict | None, snap: dict,
            ai, page_meta: dict) -> dict:
    """Last database step: duplicate check, create the listing, record the decision."""
    with Session(engine) as session:
        cand = session.get(Candidate, cid)
        t0 = datetime.now(timezone.utc)
        existing = find_duplicate_tool(session, cand.website_url, cand.name, exclude_id=cand.tool_id)
        if existing is None and listing and listing.get("name"):
            existing = find_duplicate_tool(session, cand.website_url, listing["name"], exclude_id=cand.tool_id)
        if existing is not None:
            verdict.outcome = "reject"
            summary.update(outcome="reject", reasons=[f"Duplicate of existing listing '{existing.name}'"])
            cand.status = "rejected"
        elif verdict.outcome == "reject":
            cand.status = "rejected"
        elif listing is None:
            cand.status = "needs_review"
        else:
            status = "published" if verdict.outcome == "publish" else "needs_review"
            try:
                tool = create_tool_from_candidate(
                    session, cand, name=listing["name"] or cand.name, category=listing["category"],
                    description=listing["description"], price_type=listing["price_type"],
                    tags=listing["tags"], status=status,
                )
                tool.tagline = listing["tagline"]
                tool.details = {
                    "key_features": listing["key_features"], "use_cases": listing["use_cases"],
                    "audience": listing["audience"], "faq": listing["faq"],
                    "pricing_summary": listing.get("pricing_summary"),
                    "source_name": snap["source"], "ai_model": ai.model if ai else None,
                    "generated_at": datetime.now(timezone.utc).isoformat(),
                    # From the tool's OWN website (never from the directory we found it on)
                    "logo_url": page_meta.get("logo_url"), "image_url": page_meta.get("image_url"),
                }
                summary["tool_id"] = str(tool.id)
            except DuplicateToolError as exc:  # listed meanwhile (e.g. by a parallel run)
                verdict.outcome = "reject"
                summary.update(outcome="reject", reasons=[str(exc)])
                cand.status = "rejected"
            except PublishError as exc:
                cand.status = "needs_review"
                summary.update(outcome="review", reasons=summary["reasons"] + [str(exc)])
        cand.decision = summary
        cand.pipeline_status = "done" if listing or verdict.outcome == "reject" else "skipped"
        cand.pipeline_at = datetime.now(timezone.utc)
        _run(session, cid, "decide", "success", output=summary, started=t0)
        if verdict.automatic and summary["outcome"] in ("publish", "reject"):
            log_activity(session, actor="system", action=f"pipeline.{summary['outcome']}",
                         entity_type="candidate", entity_id=str(cid),
                         detail={"name": listing["name"] if listing else snap["name"],
                                 "reasons": summary["reasons"]})
        session.commit()
    return summary


async def process_candidate(cid: uuid.UUID, *, force: bool = False) -> dict:
    """Run the whole pipeline for one candidate. Never raises; returns the decision.

    Database steps run in the database thread pool (run_db) so this coroutine never freezes
    the worker's event loop while waiting on the database."""
    engine = get_engine()
    started = datetime.now(timezone.utc)
    first = await run_db(_start, engine, cid, force, started)
    if first[0] == "done":
        return first[1]
    _, snap, settings = first

    listing, page_text, ai, ai_failed, page_meta = None, "", None, False, {}
    if snap["trust_status"] != "fail" and snap["robots"] is not False:
        page = await fetch_page(snap["url"])
        if page.ok and page.from_cache and "logo_url" not in page.meta:
            page = await fetch_page(snap["url"], use_cache=False)  # older cache: no logo info yet
        page_meta = page.meta or {}
        await run_db(_log_step, engine, cid, "fetch", "success" if page.ok else "error", started=started,
                     output={"status": page.status_code, "chars": len(page.text), "cached": page.from_cache},
                     error=page.error)
        if is_temporary_failure(page):
            reason = f"Website could not be read right now ({page.error or page.status_code})"
            if await run_db(_schedule_retry, engine, cid, "fetch_failures", MAX_FETCH_RETRIES, reason,
                            snap["trust_score"]):
                return {"outcome": "retry", "reasons": ["Website could not be read right now; will retry later"]}
        if page.ok and len(page.text) >= 200:
            pricing = ""
            if page.meta.get("links", {}).get("pricing"):
                p2 = await fetch_page(urljoin(page.final_url or snap["url"], "/pricing"))
                pricing = p2.text if p2.ok else ""
            page_text = page.text + " " + pricing
            prompt = build_prompt(snap["name"], snap["url"], page.meta.get("title", ""),
                                  page.meta.get("meta_description", ""), page.text, pricing)
            t0 = datetime.now(timezone.utc)
            try:
                ai = await asyncio.to_thread(generate_listing, prompt)
                listing = clean_listing(ai.listing.model_dump())
                await run_db(_log_step, engine, cid, "generate", "success", started=t0, ai=ai, output={
                    "model": ai.model, "tokens_in": ai.input_tokens, "tokens_out": ai.output_tokens,
                    "cost_usd": ai.cost_usd, "listing": listing,
                })
            except QuotaExhausted:
                # Free allowance used up: leave the tool untouched; it is picked up after the reset.
                await run_db(_log_step, engine, cid, "generate", "skipped", started=t0,
                             error="Free AI allowance used up for today; will retry after the reset")
                return {"outcome": "quota", "reasons": ["Free AI allowance used up for today"]}
            except Exception as exc:  # noqa: BLE001
                ai_failed = True
                await run_db(_log_step, engine, cid, "generate", "error", started=t0, error=str(exc)[:500])
                # AI service hiccup: try again on a later run. "Busy" replies (the AI is
                # overloaded, nothing wrong with this tool) get more chances than real errors.
                allowed = MAX_BUSY_RETRIES if _ai_busy(exc) else MAX_AI_FAILURES
                if await run_db(_schedule_retry, engine, cid, "ai_failures", allowed,
                                f"AI service error ({type(exc).__name__})", snap["trust_score"]):
                    return {"outcome": "retry", "reasons": ["AI service error; will retry later"]}

    copied = copy_ratio(listing["description"], page_text) if listing else 0.0
    verdict = decide(trust_status=snap["trust_status"], trust_score=snap["trust_score"],
                     listing=listing, copied=copied, settings=settings)
    summary = verdict.as_dict() | {
        "copy_ratio": copied, "trust_score": snap["trust_score"],
        "ai_confidence": listing.get("confidence") if listing else None,
        "model": ai.model if ai else None, "decided_at": datetime.now(timezone.utc).isoformat(),
    }
    if ai_failed and listing is None and verdict.outcome == "review":
        summary["reasons"] = ["The AI service failed several times for this tool. "
                              "Write the listing yourself, or press 'Write listing with AI now' later."]
    return await run_db(_finish, engine, cid, verdict, summary, listing, snap, ai, page_meta)


TRUST_BAR_REASON = "is below the publish bar of"  # the wording decide() uses


def release_waiting(session: Session, settings: dict) -> list[str]:
    """Publish review-queue tools that were held back ONLY because their trust score was under
    the publish bar, once they meet the current bar (e.g. after the bar is lowered in Settings).

    Needs no AI call. Tools with any other reason (AI concerns, low AI confidence, copied
    text, unreadable website) stay for a person. Caller commits. Returns the names published."""
    if not settings.get("auto_publish_enabled"):
        return []
    min_trust = float(settings["auto_publish_min_trust"])
    published: list[str] = []
    now = datetime.now(timezone.utc)
    waiting = (
        session.query(Candidate, Tool)
        .join(Tool, Tool.id == Candidate.tool_id)
        .filter(Candidate.status == "needs_review", Tool.status == "needs_review",
                Candidate.trust_status == "pass", Candidate.trust_score >= min_trust)
        .all()
    )
    for cand, tool in waiting:
        old = cand.decision or {}
        reasons = old.get("reasons") or []
        if old.get("outcome") != "review" or not reasons or not all(TRUST_BAR_REASON in r for r in reasons):
            continue
        conf = old.get("ai_confidence")
        why = (f"Trust {cand.trust_score:.0f} meets the publish bar of {min_trust:.0f}"
               + (f", AI confidence {float(conf):.0%}" if conf is not None else "") + ", no concerns"
               + " (re-checked from the review queue)")
        tool.status = "published"
        tool.published_at = tool.published_at or now
        cand.status = "published"
        cand.decision = old | {"outcome": "publish", "automatic": True, "reasons": [why],
                               "earlier_reasons": reasons, "decided_at": now.isoformat()}
        log_activity(session, actor="system", action="pipeline.publish", entity_type="candidate",
                     entity_id=str(cand.id), detail={"name": tool.name, "reasons": [why]})
        published.append(tool.name)
    return published


def _release_waiting(engine, force: bool) -> int:
    with Session(engine) as session:
        settings = settings_store.get_all(session)
        if not settings["pipeline_enabled"] and not force:
            return 0  # robot switched off in Settings
        names = release_waiting(session, settings)
        session.commit()
    if names:
        logger.info("published %d tools from the review queue (trust bar met)", len(names))
    return len(names)


def _prepare_batch(engine, limit: int, force: bool):
    """("stop", counts) or ("go", claimed ids, settings)."""
    with Session(engine) as session:
        settings = settings_store.get_all(session)
        if not settings["pipeline_enabled"] and not force:
            return ("stop", {"status": "off", "processed": 0})
        budget = float(settings["daily_ai_cap_usd"]) - spent_today(session)
        if budget <= 0:
            return ("stop", {"status": "daily_cap_reached", "processed": 0})
        if all_providers_paused():
            return ("stop", {"status": "free_quota_used_up", "processed": 0})
        now = datetime.now(timezone.utc)
        # Free tools claimed by a run that crashed or was stopped, so they are picked up again.
        session.query(Candidate).filter(
            Candidate.pipeline_status == CLAIMED, Candidate.pipeline_at < now - STALE_CLAIM
        ).update({"pipeline_status": None}, synchronize_session=False)
        session.commit()
        # Newest listings first (then older ones); among equally new, the most trustworthy.
        trust_rank = case((Candidate.trust_status == "pass", 0),
                          (Candidate.trust_status == "grey", 1), else_=2)
        rows = (
            session.query(Candidate.id, Candidate.dedupe_key)
            .filter(Candidate.status == "candidate", Candidate.pipeline_status.is_(None),
                    Candidate.trust_status.isnot(None))
            .order_by(func.coalesce(Candidate.listed_at, Candidate.found_at).desc(), trust_rank,
                      Candidate.trust_score.desc().nullslast())
            .limit(limit * 2)
            .all()
        )
        # Two finds of the same tool never run side by side; the second waits for the next
        # run, where it is rejected as a duplicate without an AI call.
        ids, keys = [], set()
        for cid, key in rows:
            if key and key in keys:
                continue
            keys.add(key)
            ids.append(cid)
        ids = ids[:limit]
        # Claim them, so a parallel run (or an admin "process now") never takes the same tool.
        if ids:
            claimed = set(session.execute(
                update(Candidate)
                .where(Candidate.id.in_(ids), Candidate.pipeline_status.is_(None))
                .values(pipeline_status=CLAIMED, pipeline_at=now)
                .returning(Candidate.id)
            ).scalars())
            session.commit()
            ids = [cid for cid in ids if cid in claimed]
        return ("go", ids, settings)


def _spent_today(engine) -> float:
    with Session(engine) as session:
        return spent_today(session)


def _mark_error(engine, cid: uuid.UUID) -> None:
    with Session(engine) as session:
        cand = session.get(Candidate, cid)
        if cand:
            cand.pipeline_status, cand.pipeline_at = "error", datetime.now(timezone.utc)
            session.commit()


def _release(engine, ids: list) -> None:
    with Session(engine) as session:
        session.query(Candidate).filter(
            Candidate.id.in_(ids), Candidate.pipeline_status == CLAIMED
        ).update({"pipeline_status": None}, synchronize_session=False)
        session.commit()


async def run_pipeline(limit: int = 25, *, concurrency: int = 3, force: bool = False) -> dict:
    """Process trust-checked candidates that have not been through the pipeline yet."""
    engine = get_engine()
    # No AI needed, so this runs even when the free AI allowance is used up.
    released = await run_db(_release_waiting, engine, force)
    prepared = await run_db(_prepare_batch, engine, limit, force)
    if prepared[0] == "stop":
        return prepared[1] | {"released_from_queue": released}
    _, ids, settings = prepared

    sem = asyncio.Semaphore(concurrency)
    counts = {"status": "ok", "processed": 0, "publish": 0, "review": 0, "reject": 0, "errors": 0,
              "released_from_queue": released}

    async def one(cid):
        async with sem:
            if counts["status"] != "ok":
                return  # cap reached or free allowance used up: stop the batch
            if await run_db(_spent_today, engine) >= float(settings["daily_ai_cap_usd"]):
                counts["status"] = "daily_cap_reached"  # re-check the cap between items
                return
            try:
                res = await asyncio.wait_for(process_candidate(cid), timeout=ITEM_TIMEOUT_S)
                if res.get("outcome") == "quota":
                    counts["status"] = "free_quota_used_up"
                    return
                counts["processed"] += 1
                counts[res.get("outcome", "review")] = counts.get(res.get("outcome", "review"), 0) + 1
            except Exception:  # noqa: BLE001
                logger.exception("pipeline failed for %s", cid)
                counts["errors"] += 1
                await run_db(_mark_error, engine, cid)

    try:
        await asyncio.gather(*(one(cid) for cid in ids))
    finally:
        # Anything still claimed (batch stopped early, quota, or the job timed out) goes back.
        # Done directly (not via the pool) so it also runs while the job is being cancelled.
        if ids:
            _release(engine, ids)
    return counts
