# Recent context

2026-12-08 (Task I). GitHub repos are their own section: /repos + /repos/<slug> (repo = same-tool key starts with github.com/). /tools shows tools only. Use `listingPath()` for any listing link. Gemini free embeddings (1,000/day) run out during big imports — embeddings now pause until reset (never paid OpenRouter). After a restart: release claims (`pipeline_status='running'` -> null) and run `scripts/backfill_repo_meta.py`.

2026-12-08 (Task G). Site fully automated: directories (newest first) -> trust checks (newest first) -> free AI listing (newest first) -> auto publish/reject/review. Automation switches ON.

- Same tool is never listed twice: `services/same_tool.py` + unique `tools.dedupe_key` (migration 0008). Ingest skips anything already found (any status).
- Full import: `python scripts/backfill_directories.py` (resumable). At restart: 345 + 345 pages done of 2,509 Futurepedia + 2,238 AI Kendra; ~2 h at 2.5 s/page per site.
- AI is free-only (Gemini free tier, then OpenRouter :free, 50/day on a free account). Free quotas are the bottleneck: a few hundred listings/day, so all ~4,000 new finds take days; the pipeline pauses until each daily reset.
- Worker: `python scripts/run_worker.py`. Nothing runs when the machine is off; hosting not set up yet (render.yaml + Vercel in README).
- 35 legacy HN slash-twin candidates are rejected automatically by the pipeline (no AI cost); admin cleanup optional.
