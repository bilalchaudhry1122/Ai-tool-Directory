"""Run GitHub poll twice to prove ingest + dedupe."""

from __future__ import annotations

import asyncio
import logging

from app.core.config import get_settings
from app.queue.jobs import poll_github

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("scripts.run_github_poll")


async def _run_once(label: str) -> dict:
    result = await poll_github({})
    logger.info("%s -> %s", label, result)
    return result


async def main() -> None:
    get_settings.cache_clear()
    settings = get_settings()
    print(f"github_token_set={bool(settings.github_token)}")

    first = await _run_once("pass1")
    second = await _run_once("pass2")

    if first.get("status") != "success":
        raise SystemExit(f"pass1 failed: {first}")
    if second.get("status") != "success":
        raise SystemExit(f"pass2 failed: {second}")

    if first.get("found", 0) == 0:
        raise SystemExit(f"pass1 found=0 (check query/token): {first}")

    # Second pass should mostly hit exact/near dupes.
    if second.get("new", 0) > first.get("new", 0) and second.get("skipped_dupes", 0) == 0:
        if second.get("skipped_near_dupes", 0) == 0:
            raise SystemExit(f"pass2 unexpected growth without dupes: {second}")

    print("github_poll=ok")
    print(
        f"pass1_found={first.get('found')} pass1_new={first.get('new')} "
        f"pass1_dupes={first.get('skipped_dupes')} pass1_near={first.get('skipped_near_dupes')}"
    )
    print(
        f"pass2_found={second.get('found')} pass2_new={second.get('new')} "
        f"pass2_dupes={second.get('skipped_dupes')} pass2_near={second.get('skipped_near_dupes')}"
    )


if __name__ == "__main__":
    asyncio.run(main())
