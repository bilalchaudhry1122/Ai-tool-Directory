"""One-off: read EVERY tool page of every enabled directory source (Futurepedia, AI Kendra).

Same politeness as the hourly job (robots.txt, 2.5 s per page per site, names + links only),
sites run side by side, progress is saved every 50 pages, and a Redis lock stops the hourly
job from reading the same site at the same time. Safe to stop and start again.

Usage (from the api folder):  python scripts/backfill_directories.py
"""

from __future__ import annotations

import asyncio
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy.orm import Session  # noqa: E402

from app.db.models.source import Source  # noqa: E402
from app.db.session import get_engine  # noqa: E402
from app.sources.directory import SOURCE_TYPE, poll_directory  # noqa: E402

logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(message)s")
STEP = 200  # pages per call; each call saves every 50


async def backfill(key: str) -> None:
    total_found = total_new = 0
    while True:
        res = await poll_directory(key, per_run=STEP)
        if res.status == "busy":
            print(f"[{key}] hourly job is reading this site; waiting 2 min", flush=True)
            await asyncio.sleep(120)
            continue
        total_found += res.found
        total_new += int(res.ingest.get("new", 0) or 0)
        left = res.sitemap_items - res.already_processed - res.processed
        print(f"[{key}] read {res.processed} pages (found {res.found}, no link {res.no_link}, "
              f"errors {res.errors}) | new tools so far {total_new} | pages left ~{max(left, 0)}",
              flush=True)
        if res.status == "error":
            print(f"[{key}] error: {res.error_message}; retrying in 60 s", flush=True)
            await asyncio.sleep(60)
            continue
        # Done when nothing is left, or only pages with temporary errors remain (hourly job retries them).
        if res.processed == 0 or left <= 0 or res.processed == res.errors:
            print(f"[{key}] DONE. tool links found {total_found}, new tools {total_new}", flush=True)
            return


async def main() -> None:
    with Session(get_engine()) as session:
        keys = [k for (k,) in session.query(Source.key)
                .filter(Source.type == SOURCE_TYPE, Source.enabled.is_(True))]
    print("backfilling:", keys, flush=True)
    await asyncio.gather(*(backfill(k) for k in keys))


if __name__ == "__main__":
    asyncio.run(main())
