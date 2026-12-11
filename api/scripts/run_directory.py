"""Process a few new tool pages from a directory source and print the outcome.

Usage: python scripts/run_directory.py site:futurepedia.io 5
"""

from __future__ import annotations

import asyncio
import logging
import sys

from app.core.config import get_settings
from app.sources.directory import poll_directory

logging.basicConfig(level=logging.WARNING)


async def main(key: str, limit: int) -> None:
    get_settings.cache_clear()
    res = await poll_directory(key, per_run=limit)
    print(res.as_dict())


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 5))
