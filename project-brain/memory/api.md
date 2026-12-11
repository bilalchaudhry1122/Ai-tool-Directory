# API endpoints

## Implemented

| Method | Path | Notes |
|--------|------|-------|
| GET | `/` | Links to docs/health |
| GET | `/health` | db, redis, sentry, langsmith, gemini, openrouter, embeddings provider, job_heartbeat |
| GET | `/docs` | OpenAPI |
| GET | `/sources` | Discovery sources (admin token required since the Dec 8 health check) |
| GET | `/candidates?limit=` | Admin token required. Recent candidates (`total` + page; includes trust_score/trust_status/robots_allowed) |
| GET | `/source-runs?limit=` | Admin token required. Poll history |

## Admin (Task B) — bearer JWT, called only by the website server

| Method | Path | Notes |
|--------|------|-------|
| POST | `/admin/login` | email+password -> JWT; 5 fails / 15 min lockout; 503 if admin env unset |
| GET | `/admin/overview` `/candidates` `/candidates/{id}` `/tools` `/tools/{id}` `/sources` `/pipeline-runs` `/costs` `/settings` `/activity` | read |
| POST | `/admin/candidates/{id}/approve` `/reject` `/recheck`, `/admin/trust/run`, `/admin/sources/{key}/run` | actions (logged) |
| PATCH/DELETE | `/admin/tools/{id}`, `/admin/sources/{id}` | DELETE tool = soft remove |
| POST | `/admin/sources/directory` | add a directory website (name, sitemap_url, include paths, terms_confirmed required); `/admin/sources/{key}/run` also runs directory sources; `/admin/sources` returns `progress` + `config` for directories |
| PUT | `/admin/settings` | validated keys only (services/settings_store.py) |
| POST | `/admin/maintenance/normalize-candidates?dry_run=true` | fixes legacy trailing-slash dupes |

| POST | `/admin/candidates/{id}/generate`, `/admin/pipeline/run?limit=` | AI pipeline on demand |

## Public (Task D) — published tools only, read by the website server

| Method | Path | Notes |
|--------|------|-------|
| GET | `/public/stats` | total, free_to_try, added_today/week, last_published_at, per-category counts |
| GET | `/public/tools` | q (every word must match name/tagline/description), category, price, sort new/name, limit<=48, offset |
| GET | `/public/tools/{slug}` | full listing + 4 alternatives (same category; pgvector if embeddings, else newest) |
| GET | `/public/slugs` | for sitemap |


