"""Run HN poll twice to prove ingest + exact dedupe."""

from __future__ import annotations

import asyncio
import logging

from app.queue.jobs import poll_hackernews

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("scripts.run_hn_poll")


async def _run_once(label: str) -> dict:
    # Jobs expect arq ctx; redis optional for this smoke path.
    result = await poll_hackernews({})
    logger.info("%s -> %s", label, result)
    return result


async def main() -> None:
    first = await _run_once("pass1")
    second = await _run_once("pass2")

    if first.get("status") != "success":
        raise SystemExit(f"pass1 failed: {first}")
    if second.get("status") != "success":
        raise SystemExit(f"pass2 failed: {second}")

    # Second pass over the same window should not insert duplicates.
    if second.get("new", 0) != 0:
        # Allow tiny race of brand-new HN posts between passes; still require dupes skipped.
        if second.get("skipped_dupes", 0) == 0 and first.get("new", 0) > 0:
            raise SystemExit(
                f"pass2 unexpected new={second.get('new')} without dupes skipped: {second}"
            )

    print("hn_poll=ok")
    print(f"pass1_found={first.get('found')} pass1_new={first.get('new')}")
    print(f"pass2_found={second.get('found')} pass2_new={second.get('new')} pass2_dupes={second.get('skipped_dupes')}")


if __name__ == "__main__":
    asyncio.run(main())
