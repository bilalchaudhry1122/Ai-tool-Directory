"""Run trust checks on unchecked candidates and print a summary."""

from __future__ import annotations

import asyncio
import logging
import sys

from app.core.config import get_settings
from app.services.trust import run_trust_checks

logging.basicConfig(level=logging.INFO)


async def main(limit: int) -> None:
    get_settings.cache_clear()
    settings = get_settings()
    print(f"safe_browsing_key_set={bool(settings.google_safe_browsing_api_key)}")
    print(f"crawler_contact_set={bool(settings.crawler_contact_email)}")
    counts = await run_trust_checks(limit=limit)
    print(f"trust_run={counts}")


if __name__ == "__main__":
    asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 10))
