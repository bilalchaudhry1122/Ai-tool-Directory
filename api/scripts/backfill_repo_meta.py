"""One-off: add GitHub repo facts (stars, language, license ...) to repos checked before they
were stored. New repos get them from the trust check; the weekly re-check keeps them fresh.

Usage (from api/):  python scripts/backfill_repo_meta.py
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy.orm import Session  # noqa: E402

from app.db.models.candidate import Candidate  # noqa: E402
from app.db.models.tool import Tool  # noqa: E402
from app.db.session import get_engine  # noqa: E402
from app.services.trust import fetch_repo, github_repo_from_url, repo_meta  # noqa: E402


async def main() -> None:
    engine = get_engine()
    done = missing = 0
    for model in (Tool, Candidate):
        with Session(engine) as session:
            rows = (
                session.query(model)
                .filter(model.dedupe_key.like("github.com/%"), model.trust_breakdown.isnot(None))
                .all()
            )
            for row in rows:
                if (row.trust_breakdown or {}).get("repo"):
                    continue
                repo = github_repo_from_url(row.website_url)
                data = await fetch_repo(*repo) if repo else None
                if data is None:
                    missing += 1
                    continue
                # Assign a new dict so the JSONB change is saved.
                row.trust_breakdown = {**row.trust_breakdown, "repo": repo_meta(data)}
                done += 1
                await asyncio.sleep(0.3)  # gentle on the GitHub API
            session.commit()
        print(f"{model.__tablename__}: updated so far {done}, not found {missing}")


if __name__ == "__main__":
    asyncio.run(main())
