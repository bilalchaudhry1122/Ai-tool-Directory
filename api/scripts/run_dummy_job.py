"""Enqueue dummy_heartbeat and process it with a burst worker."""

from __future__ import annotations

import asyncio
import logging

from arq import create_pool
from arq.worker import Worker

from app.queue.arq_worker import get_redis_settings, on_shutdown, on_startup
from app.queue.jobs import HEARTBEAT_KEY, dummy_heartbeat

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("scripts.run_dummy_job")


async def main() -> None:
    redis = await create_pool(get_redis_settings())
    job = await redis.enqueue_job("dummy_heartbeat")
    if job is None:
        raise SystemExit("Failed to enqueue dummy_heartbeat")

    logger.info("enqueued job_id=%s", job.job_id)

    worker = Worker(
        functions=[dummy_heartbeat],
        redis_pool=redis,
        burst=True,
        on_startup=on_startup,
        on_shutdown=on_shutdown,
        handle_signals=False,
        max_burst_jobs=1,
    )
    await worker.async_run()

    last = await redis.get(HEARTBEAT_KEY)
    if not last:
        raise SystemExit("Heartbeat key missing after job")

    # arq may return bytes
    if isinstance(last, bytes):
        last = last.decode("utf-8")

    print("dummy_job=ok")
    print(f"heartbeat={last}")
    await redis.aclose()


if __name__ == "__main__":
    asyncio.run(main())
