"""Background jobs: heartbeat + Hacker News + GitHub polls."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone

from app.services.ingest import ingest_candidates
from app.services.trust import run_trust_checks
from app.db.models.source import Source
from app.db.session import get_engine
from sqlalchemy.orm import Session
from app.sources import github, hackernews
from app.sources.directory import SOURCE_TYPE as DIRECTORY_TYPE, poll_directory

logger = logging.getLogger("queue.jobs")

HEARTBEAT_KEY = "jobs:dummy_heartbeat:last"
HN_LAST_KEY = "jobs:poll_hackernews:last"
GITHUB_LAST_KEY = "jobs:poll_github:last"
TRUST_LAST_KEY = "jobs:trust_checks:last"


async def dummy_heartbeat(ctx: dict) -> dict:
    """Log a heartbeat and store the timestamp in Redis for /health."""
    now = datetime.now(timezone.utc).isoformat()
    redis = ctx.get("redis")
    if redis is not None:
        await redis.set(HEARTBEAT_KEY, now)

    logger.info("dummy_heartbeat ran at %s", now)
    return {"ok": True, "ran_at": now}


async def poll_hackernews(ctx: dict) -> dict:
    """Fetch HN candidates and ingest with exact URL + embedding dedupe."""
    try:
        items = await hackernews.fetch_candidates()
        result = ingest_candidates(items, source_key=hackernews.SOURCE_KEY)
        payload = result.as_dict()
        now = datetime.now(timezone.utc).isoformat()
        redis = ctx.get("redis")
        if redis is not None:
            await redis.set(HN_LAST_KEY, now)

        logger.info(
            "poll_hackernews status=%s found=%s new=%s dupes=%s near=%s invalid=%s",
            payload["status"],
            payload["found"],
            payload["new"],
            payload["skipped_dupes"],
            payload.get("skipped_near_dupes", 0),
            payload["skipped_invalid"],
        )
        if payload["status"] != "success":
            raise RuntimeError(payload.get("error_message") or "HN ingest failed")
        return payload
    except Exception:
        logger.exception("poll_hackernews failed")
        raise


async def poll_github(ctx: dict) -> dict:
    """Fetch GitHub repo candidates and ingest with exact URL + embedding dedupe."""
    try:
        items = await github.fetch_candidates()
        result = ingest_candidates(items, source_key=github.SOURCE_KEY)
        payload = result.as_dict()
        now = datetime.now(timezone.utc).isoformat()
        redis = ctx.get("redis")
        if redis is not None:
            await redis.set(GITHUB_LAST_KEY, now)

        logger.info(
            "poll_github status=%s found=%s new=%s dupes=%s near=%s invalid=%s",
            payload["status"],
            payload["found"],
            payload["new"],
            payload["skipped_dupes"],
            payload.get("skipped_near_dupes", 0),
            payload["skipped_invalid"],
        )
        if payload["status"] != "success":
            raise RuntimeError(payload.get("error_message") or "GitHub ingest failed")
        return payload
    except Exception:
        logger.exception("poll_github failed")
        raise


async def trust_checks(ctx: dict) -> dict:
    """Score the newest unchecked candidates (robots-aware, rate-limited)."""
    try:
        counts = await run_trust_checks(limit=200, concurrency=8)
        redis = ctx.get("redis")
        if redis is not None:
            await redis.set(TRUST_LAST_KEY, datetime.now(timezone.utc).isoformat())
        logger.info("trust_checks %s", counts)
        return counts
    except Exception:
        logger.exception("trust_checks failed")
        raise


async def poll_directories(ctx: dict) -> dict:
    """Process new tool pages from every enabled directory source, one site at a time."""
    with Session(get_engine()) as session:
        keys = [
            k for (k,) in session.query(Source.key)
            .filter(Source.type == DIRECTORY_TYPE, Source.enabled.is_(True))
            .order_by(Source.key)
        ]
    async def one(key: str) -> tuple[str, dict]:
        try:
            res = await poll_directory(key)
            logger.info(
                "poll_directory %s status=%s sitemap=%s done=%s processed=%s found=%s new=%s",
                key, res.status, res.sitemap_items, res.already_processed, res.processed,
                res.found, res.ingest.get("new"),
            )
            return key, res.as_dict()
        except Exception:  # noqa: BLE001 — one bad site must not stop the others
            logger.exception("poll_directory %s failed", key)
            return key, {"status": "error"}

    # Sites run side by side: each is a different domain with its own 2.5 s/page throttle.
    return dict(await asyncio.gather(*(one(k) for k in keys)))


async def ai_pipeline(ctx: dict) -> dict:
    """Write listings for trust-checked candidates and apply the decision rules."""
    from app.services.pipeline import run_pipeline

    # AI calls stay spaced ~4.5 s apart (free per-minute limits) however many run at once;
    # 4 at a time keeps the AI busy while other tools' websites are being read.
    res = await run_pipeline(limit=150, concurrency=4)
    logger.info("ai_pipeline %s", res)
    return res


async def write_blog_post(ctx: dict) -> dict:
    """Blog: one news roundup for the keyword that has waited longest (if the daily limit allows)."""
    from app.services.blog import run_blog

    res = await run_blog()
    logger.info("write_blog_post %s", res)
    return res


async def publish_scheduled(ctx: dict) -> dict:
    """Blog: scheduled posts whose time has come are marked published."""
    from app.services.blog import run_publish_due

    res = await run_publish_due()
    if res["published"]:
        logger.info("publish_scheduled %s", res)
    return res


async def write_blog_guide(ctx: dict) -> dict:
    """Blog: one guide from our own listings for the guide topic that has waited longest (1 a day)."""
    from app.services.guides import run_guide

    res = await run_guide()
    logger.info("write_blog_guide %s", res)
    return res


async def recheck_published(ctx: dict) -> dict:
    """Weekly: re-run trust checks on live tools; take down any that now look risky."""
    from datetime import datetime, timezone

    from app.db.models.tool import Tool
    from app.services.activity import log_activity
    from app.services.trust import TemporaryCheckError, check_url

    with Session(get_engine()) as session:
        rows = [
            (t.id, t.website_url)
            for t in session.query(Tool).filter(Tool.status == "published")
            .order_by(Tool.updated_at.asc()).limit(50)
        ]
    removed = 0
    for tid, url in rows:
        try:
            # A temporary failure (timeout, server error) never removes a live tool:
            # it keeps its old score and is checked again first next week.
            res = await check_url(url, final=False)
        except TemporaryCheckError as exc:
            logger.info("recheck skipped for %s (temporary: %s)", url, exc)
            continue
        except Exception:  # noqa: BLE001
            logger.exception("recheck failed for %s", url)
            continue
        with Session(get_engine()) as session:
            tool = session.get(Tool, tid)
            tool.trust_score, tool.trust_breakdown = res.score, res.breakdown
            tool.updated_at = datetime.now(timezone.utc)
            if res.status == "fail":
                tool.status = "removed"
                removed += 1
                log_activity(session, actor="system", action="recheck.remove", entity_type="tool",
                             entity_id=str(tid), detail={"name": tool.name, "score": res.score})
            session.commit()
    return {"checked": len(rows), "removed": removed}


async def draft_review_queue(ctx: dict) -> dict:
    """Review queue: draft listings for tools whose website our reader could not read (a few per run)."""
    from app.services.review_draft import draft_review_queue as run

    res = await run()
    logger.info("draft_review_queue %s", res)
    return res
