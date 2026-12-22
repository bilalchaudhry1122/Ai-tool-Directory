"""arq worker settings. Run: python -m arq app.queue.arq_worker.WorkerSettings"""

from __future__ import annotations

import logging

from arq import cron, func
from arq.connections import RedisSettings

from app.core.config import get_settings
from app.core.langsmith_client import init_langsmith
from app.core.sentry import init_sentry
from app.queue.jobs import (
    ai_pipeline,
    draft_review_queue,
    dummy_heartbeat,
    poll_directories,
    poll_github,
    poll_hackernews,
    publish_scheduled,
    recheck_published,
    trust_checks,
    write_blog_guide,
    write_blog_post,
)

logger = logging.getLogger("queue.worker")


def get_redis_settings() -> RedisSettings:
    settings = get_settings()
    if not settings.redis_url:
        raise RuntimeError("REDIS_URL is not set")
    rs = RedisSettings.from_dsn(settings.redis_url)
    # Hosted Redis (Upstash) over TLS can be slow to connect and drops idle sockets;
    # arq's 1 s default made the worker exit on a single slow connect.
    rs.conn_timeout = 10
    rs.conn_retries = 10
    rs.conn_retry_delay = 3
    rs.retry_on_timeout = True
    return rs


async def on_startup(ctx: dict) -> None:
    sentry_on = init_sentry(component="worker")
    langsmith_on = init_langsmith()
    logger.info(
        "arq worker startup (sentry=%s langsmith=%s)",
        "on" if sentry_on else "off",
        "on" if langsmith_on else "off",
    )


async def on_shutdown(ctx: dict) -> None:
    logger.info("arq worker shutdown")


class WorkerSettings:
    """Settings object consumed by the `arq` CLI."""

    functions = [dummy_heartbeat, poll_hackernews, poll_github, func(trust_checks, timeout=1100), func(poll_directories, timeout=1500),
                 func(ai_pipeline, timeout=1140), func(recheck_published, timeout=1800),
                 func(write_blog_post, timeout=900), func(write_blog_guide, timeout=600), publish_scheduled,
                 func(draft_review_queue, timeout=600)]
    cron_jobs = [
        # Health signal twice an hour
        cron(dummy_heartbeat, minute={0, 30}, run_at_startup=False),
        # HN poll every 4 hours (matches sources.schedule_cron seed)
        cron(
            poll_hackernews,
            hour={0, 4, 8, 12, 16, 20},
            minute={5},
            run_at_startup=False,
        ),
        # GitHub poll every 4 hours, offset from HN (:25)
        cron(
            poll_github,
            hour={0, 4, 8, 12, 16, 20},
            minute={25},
            run_at_startup=False,
        ),
        # Directory sites (Futurepedia, AI Kendra): new tool pages hourly at :15
        cron(poll_directories, minute={15}, run_at_startup=False, timeout=1500),
        # Trust checks every 20 min (200 each, 8 at a time) so they keep up with big imports
        cron(trust_checks, minute={10, 30, 50}, run_at_startup=False, timeout=1100),
        # AI listing pipeline every 20 minutes, up to 19 min each so runs never overlap (off = no-op)
        cron(ai_pipeline, minute={5, 25, 45}, run_at_startup=False, timeout=1140),
        # Blog: try every 3 hours; the job stops itself once the day's posts are written,
        # so a keyword with too little news is simply retried with the next keyword later.
        cron(write_blog_post, hour={1, 4, 7, 10, 13, 16, 19, 22}, minute={40}, run_at_startup=False,
             timeout=900),
        # Blog guides: try three times a day; the job stops itself after the day's guide.
        cron(write_blog_guide, hour={2, 11, 20}, minute={50}, run_at_startup=False, timeout=600),
        # Blog: scheduled posts whose time has come are marked published (every 5 minutes)
        cron(publish_scheduled, minute=set(range(0, 60, 5)), run_at_startup=True, timeout=120),
        # Review queue: AI drafts for tools whose website could not be read (8 an hour, at :35)
        cron(draft_review_queue, minute={35}, run_at_startup=False, timeout=600),
        # Weekly re-check of live tools (Monday 03:30 UTC)
        cron(recheck_published, weekday={0}, hour={3}, minute={30}, run_at_startup=False, timeout=1800),
    ]
    on_startup = on_startup
    on_shutdown = on_shutdown
    redis_settings = get_redis_settings()
    job_timeout = 180
    keep_result = 3600
    max_jobs = 5
