# Backend

## Status

**Week 1 engine complete.** Infra + schema + arq + HN poll → candidates with exact URL dedupe.

## Entry

- `api/app/main.py` — FastAPI app, health + discovery routers

## Config

- `api/app/core/config.py` — env settings
- Env: `api/.env`

## Database

- Models in `api/app/db/models/`; Alembic `0001_initial_schema`
- Neon connected; pgvector enabled

## Redis / queue

- arq worker: `python -m arq app.queue.arq_worker.WorkerSettings`
- Jobs: `dummy_heartbeat` (:00/:30), `trust_checks` (:10/:40, 60 each), `poll_hackernews` (every 4h at :05), `poll_github` (every 4h at :25)
- Smoke: `python scripts/run_dummy_job.py`, `python scripts/run_hn_poll.py`, `python scripts/run_github_poll.py`

## Sources

- `app/sources/hackernews.py` — Algolia Show HN (`AI`/`LLM`/`GPT`), maps to `CandidateIn`
- `app/sources/github.py` — GitHub repo search (`AI`/`LLM`/`GPT`, last ~14d); optional `GITHUB_TOKEN`
- `app/sources/url_normalize.py` — exact dedupe key
- `app/services/ingest.py` — persist + exact URL dedupe + embedding near-dupe + `source_runs`
- `app/services/dedupe.py` — pgvector cosine similarity (threshold 0.92)
- `app/services/embeddings.py` — free mode (`EMBEDDINGS_PREFER=gemini`, default): Gemini `gemini-embedding-001` @ 768d only; on daily quota (429) pauses until reset and raises `EmbeddingsPaused` (ingest then skips the near-dupe check; exact/same-tool checks still run). Paid OpenRouter embeddings only when `EMBEDDINGS_PREFER=openrouter`

## Directory sources (Task E, 2026-12-07)

- `app/sources/directory.py` — reads a site's sitemap, filters tool pages (`config.include` prefix + one segment), opens only unseen pages (`source_items`), takes h1/og:title name + "Visit"/first external non-social link, strips tracking (`url_normalize.strip_tracking`), ingests via `ingest_candidates`. raw_text = "Listed on <site>: <page>" (provenance only, never their description).
- Sources (type `directory`): `site:futurepedia.io` (sitemap_tools.xml, `/tool/`), `site:aikendra.com` (sitemap.xml, `/ai-tools/tool/`, `/open-source/`). 40 pages/source/run.
- Job `poll_directories` hourly :15 (timeout 1500s). Smoke: `python scripts/run_directory.py site:futurepedia.io 5`
- `fetcher.fetch_html` / `crawler_client` = raw polite fetch (robots, throttle, SSRF), uncached.
- Skipped on purpose: Product Hunt (user: later, API only), There's An AI For That (blocks bots).

## Trust checks (Task A, 2026-12-07)

- `app/services/fetcher.py` — robots.txt (4xx allow / 5xx deny), 2.5s per-domain throttle, SSRF guard (public IPs only, per redirect hop), UA `AIToolsDirectoryBot/0.1 (+mailto:CRAWLER_CONTACT_EMAIL)`, `page_cache` (TTL 168h)
- `app/services/trust.py` — signals https/reachable/content/domain_age (RDAP)/github_repo/safe_browsing; unavailable signals excluded from weighted avg; Safe Browsing hit = hard fail; status pass>=65, fail<40, grey between, manual if robots-disallowed
- Job `trust_checks` (hourly :45, limit 25); smoke: `python scripts/run_trust.py 8`
- Tests: `python -m pytest tests -q`

## Admin (Task B, 2026-12-07)

- `core/security.py` scrypt hash + PyJWT; `api/admin_auth.py` login + `require_admin`; `api/admin.py` routes
- `services/publishing.py` create_tool_from_candidate (shared with Task C decision engine); `services/settings_store.py` defaults all automation OFF; `services/activity.py`
- Env: ADMIN_EMAIL, ADMIN_PASSWORD_HASH, JWT_SECRET (`python scripts/hash_password.py`)

## AI pipeline (Task C, 2026-12-07)

- `services/llm.py` — Gemini structured output (`Listing` pydantic schema), primary `gemini-3.5-flash-lite`, fallback `gemini-3.1-flash-lite`, 60s HTTP timeout, every call -> `ai_calls` (estimated cost)
- `services/decision.py` — publish / review / reject rules; switches off => review with automatic=False
- `services/pipeline.py` — duplicate check first (no AI cost) -> fetch site (+/pricing) -> AI -> copy guard (7-word shingles) -> decide -> create tool (tagline + details JSONB). AI errors retried up to 3 runs (decision outcome `retry`), 240s per item cap.
- Jobs: `ai_pipeline` :05/:25/:45 (25/run, daily $ cap), `recheck_published` Mon 03:30 UTC
- Worker: `python scripts/run_worker.py` restarts arq on exit; Redis conn_timeout 10s + retries (Upstash)
- Automation switches ON since 2026-12-07 (owner request)

## Full import + free AI + logos (Task F, 2026-12-07)

- `scripts/backfill_directories.py` — reads every unseen directory page (both sites in parallel, 200/loop, Redis lock `lock:directory:<key>` 4h, saves every 50 pages; 404/410 -> `source_items.status=gone`). Safe to stop/restart.
- Free AI mode (`services/llm.py`): providers `AI_PROVIDER_ORDER=gemini,openrouter_free`; OpenRouter `:free` models only (never paid ids); quota 429 -> Redis pause `ai:pause:<provider>` until reset (daily) or 65s (per-minute); all paused -> `QuotaExhausted` -> pipeline stops batch, tool untouched. Gemini calls spaced 4.5s.
- Logos/previews from the tool's OWN site (`fetcher.extract_images`, https only) -> `tools.details.logo_url/image_url`.
- Jobs: trust_checks :10/:30/:50 (200/run, 8 parallel), ai_pipeline :05/:25/:45 (60/run, 2 parallel), directories :15 (sites in parallel).

## Same tool never twice + newest first (Task G, 2026-12-08)

- `services/same_tool.py` — `dedupe_key(url)` = host (no www) + path; home-like paths (/, /en, /en-us, /home, /index.html) collapse to host; code hosts keep owner/repo; tracking + affiliate tags (via, aff, fpr, ref_id, gclid, ...) dropped. Rule 2: same site (app./get./try. subdomains ignored) + same `name_key` ("Zocks AI" = "zocks") = same tool; skipped on shared platforms (GitHub, app stores, HF ...). `find_duplicate_tool()` used by pipeline + publishing.
- DB guarantee: `tools.dedupe_key` unique (partial, migration 0008). Removed/rejected rows keep their key, so a tool is never re-added. `publishing.DuplicateToolError` (IntegrityError in a savepoint -> duplicate) -> pipeline rejects.
- Ingest skips a find whose URL / dedupe_key / site+name matches any candidate or tool (any status).
- Pipeline early check also rejects a find whose dedupe_key matches an earlier, already-handled find (no AI cost); one find per key per batch.
- `candidates.listed_at` = directory sitemap `<lastmod>` (else post/found date). Directory reads, trust checks and the AI pipeline all go newest `coalesce(listed_at, found_at)` first. `_fill_listed_at` dated the 684 older directory finds on first run.
- `tools.listed_at` (migration 0009) copied from the candidate on publish; public `newest_first()` = coalesce(listed_at, published_at) desc, so newest tools stay on top though we publish newest->oldest.
- Throughput (2026-12-08, goal 1,000 live): `ai_pipeline` 150/run, 4 at a time, timeout 1140s (19 min, runs never overlap); AI calls still spaced 4.5s.
- Pipeline claims its batch (`pipeline_status='running'`, released in `finally`; stale claims >30 min freed at next run start) so overlapping runs / admin "process now" never take the same tool. After a hard kill, run `update candidates set pipeline_status=null where pipeline_status='running'` or wait 30 min.
- AI "busy" replies (5xx / ServerError / overloaded) get up to 10 retries (`MAX_BUSY_RETRIES`); real errors 3 (`MAX_AI_FAILURES`).

## Sentry / LangSmith / Gemini / OpenRouter

- Gemini + OpenRouter health probes; embeddings stay on Gemini free tier unless `EMBEDDINGS_PREFER=openrouter`
- LLM listing pipeline live (Task C) — see below

## Run

```bash
cd api
.\.venv\Scripts\activate
$env:PYTHONPATH='.'
uvicorn app.main:app --reload --port 8000
python scripts/run_worker.py   # worker (self-restarting)
```

## GitHub repos as their own kind (Task I, 2026-12-08)

- A tool is a **repo** when `dedupe_key` starts with `github.com/` (`IS_REPO` / `is_repo()` in `app/api/public.py`).
- Repo facts live in `tools.trust_breakdown["repo"]` (`trust.repo_meta`: full_name, owner, avatar_url, stars, forks, language, license, topics, created_at, pushed_at, archived), written by trust checks and the weekly recheck; `scripts/backfill_repo_meta.py` fills gaps.
- Public API: `kind=all|tool|repo` on `/public/tools`, `/public/stats`, `/public/category-samples`; `sort=stars` for repos; cards/full payloads carry `kind` + `repo`; `/public/slugs` returns `kind`; admin tool payload has `kind`. Alternatives stay within the same kind.

## Temporary vs definite failures (Task J, 2026-12-08)

- `fetcher.robots_allows` returns True/False from the rules, or **None** when robots.txt could not be read (5xx, timeout, network): error `robots_unavailable`, cached 10 min only. Never store None as "disallowed".
- Page cache keeps only definite results (`_definite`: ok/4xx, `robots_disallowed`, `non_public_host`); timeouts/5xx/robots_unavailable are refetched next time.
- `trust.check_url(url, final=False)` raises `TemporaryCheckError` on temporary failures; `run_trust_checks` retries up to `MAX_CHECK_TRIES`=3 (counter in `trust_breakdown.check_tries`); weekly `recheck_published` skips (never removes) on temporary failure.
- Pipeline: temporary fetch failure -> `retry` up to `MAX_FETCH_RETRIES`=3 before review.
- `fetch_page` follows one meta-refresh / one-line JS redirect on tiny pages (`redirect_target`), with robots + SSRF + throttle on the target.

## Never block the event loop with the database (2026-12-08)

- A DB round trip from the dev PC to Neon is ~0.8 s. Sync `Session` calls inside async jobs freeze every other coroutine in the worker (trust checks starved to 25/hour behind the AI pipeline).
- Rule: in async code, put DB work in a sync helper that opens its own Session and call it with `await run_db(fn, ...)` (`app/db/session.py`, 8-thread pool, below the engine's 10 connections). Done in `fetcher` (page cache), `trust.run_trust_checks` (`_save_result`, `_save_retry`) and `pipeline` (`_start`, `_log_step`, `_schedule_retry`, `_finish`, `_prepare_batch`). The pipeline's final claim release stays synchronous so it runs during cancellation.

## Blog (Task K, 2026-12-08)

- `services/news.py`: `FEEDS` (public RSS/Atom, robots.txt checked, 30-min in-process cache) + HN Algolia `search` (points >= 15). `select()`: keyword must match headline or first 300 chars (`matches`: stem + up to 3 letters, so agent/agents but not video/videogames), fresh (7 days, else 14), not used by a post in the last 14 days, max 2 per site.
- `services/blog.py`: `run_blog` (Redis lock `lock:blog:write`) -> `write_post` -> `_prepare` (blog_enabled unless force, daily AI cap, paused providers, posts today vs `blog_posts_per_day`, keyword with oldest `last_run_at`) -> news -> `_read_sources` (article text, else the feed's own text if >= 500 chars) -> `generate_post` -> `decide_post` (pure, tested) -> `_save` (also logs ai_calls task=blog + activity). Links in a post come only from `sources` (the AI cites numbers).
- `llm._generate(prompt, schema, system, max_tokens)` is the shared provider chain; `generate_listing` and `generate_post` wrap it.
- API: `app/api/blog.py` (`/admin/blog/*` admin-only, `/public/blog`, `/public/blog/{slug}`).
