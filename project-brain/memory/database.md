# Database

## Status

**Connected + schema migrated.** Neon Postgres with pgvector. Alembic head: `0006_directory_sources`.

## Connection

| Piece | Location |
|-------|----------|
| Settings | `api/app/core/config.py` → `database_url` |
| URL normalize | `api/app/db/url.py` → `postgresql+psycopg://` |
| Engine / session | `api/app/db/session.py` |
| Models | `api/app/db/models/` |
| Health probe | `check_database()` → `SELECT 1` |

## Migrations

```bash
cd api
set PYTHONPATH=.
alembic upgrade head
```

- Config: `api/alembic.ini`, `api/alembic/env.py`
- Verify: `python scripts/verify_schema.py`

## Tables

| Table | Purpose |
|-------|---------|
| `sources` | Discovery sources (HN seeded: key=`hackernews`) |
| `tools` | Listings; unique `website_url_normalized`; nullable `embedding` vector(768) |
| `candidates` | Raw finds; unique `website_url_normalized`; nullable `embedding` vector(768) |
| `source_runs` | Poll history |
| `source_items` | Directory tool pages already processed per source (status found/no_link/blocked; tool_url, tool_name); unique (source_id,item_url) |
| `page_cache` | Fetched page text/meta cache keyed by normalized URL |
| `activity_log` | Admin action audit trail |
| `app_settings` | key/value runtime settings (pipeline_enabled, auto_publish_enabled, thresholds, daily_ai_cap_usd) |
| `pipeline_runs` | Per-step pipeline history |
| `ai_calls` | Model/task/tokens/cost log |

`tools.slug` (unique) added in 0005.

## Same-tool identity (0008, 2026-12-08)

- `tools.dedupe_key` — unique partial index `uq_tools_dedupe_key` (where not null). One listing per tool forever (removed rows keep the key).
- `candidates.dedupe_key` (indexed, not unique — legacy dupes exist) and `candidates.listed_at` (indexed; directory sitemap date, else found_at). Key = `app/services/same_tool.dedupe_key`.
- `source_items.status` also `gone` (page 404/410, never retried).
- `tools.listed_at` (0009, indexed): source listing date; backfilled from linked candidates, else published_at.

## Candidate trust columns (0004)

`trust_score` float, `trust_breakdown` JSONB, `trust_status` (null=unchecked | pass | grey | fail | manual), `robots_allowed`, `trust_checked_at`.
Known data issue: 35 legacy HN candidates have trailing-slash `website_url_normalized` twins. Since 0008 they share a `dedupe_key`, so the pipeline rejects the second automatically (no AI cost); the admin cleanup is optional.

## Statuses

`candidate` | `needs_review` | `published` | `rejected` | `removed`

## Seed

- Source UUID `a0000000-0000-4000-8000-000000000001` — Hacker News, schedule `0 */4 * * *`, enabled

## Embeddings

pgvector enabled. Dim **768** (`gemini-embedding-001` / OpenRouter `text-embedding-3-small` with `dimensions=768`). Stored on candidates at ingest; near-dupe via cosine distance ≤ 0.08 (similarity ≥ 0.92).
