# AI Tools Directory — Phase 1 MVP

Automated AI tools directory. It discovers new tools (Hacker News, GitHub, Futurepedia, AI Kendra), runs safety/trust checks, has AI write an original listing from each tool's own website, auto-publishes clear wins, auto-rejects clear junk, and sends grey-zone tools to an admin review queue. Everything is visible in the admin dashboard.

## Repo layout

```
api/              FastAPI engine: sources, trust checks, AI pipeline, admin + public API, arq worker
website/          Next.js 16 app: public directory + /admin dashboard
docs/             Categories, scraping rules, source terms, decisions, account checklist
project-brain/    Agent memory, graph, and mandatory implementation pipeline
render.yaml       Render blueprint (API web service + worker)
```

## How it works

| Step | What happens | Where to see it in admin |
|------|--------------|--------------------------|
| 1. Find | Hourly: new tool pages from Futurepedia + AI Kendra sitemaps; every 4 h: Hacker News + GitHub | Sources, Candidates |
| 2. Check | Twice an hour: HTTPS, reachability, real product page, domain age, GitHub, Safe Browsing → score 0–100 | Candidates (trust column) |
| 3. Write | Every 20 min: AI reads the tool's own site and writes description, features, audience, use cases, pricing, FAQ | Pipeline, Costs |
| 4. Decide | Publish (trust ≥ 80, no concerns), reject (unsafe / not an AI tool / duplicate), otherwise review queue | Review queue, Activity |
| 5. Re-check | Weekly (Mon 03:30 UTC) live tools are re-checked; failures are taken down | Activity |

Switches and limits (auto-publish, auto-reject, trust bars, daily AI spend cap) live in **Admin → Settings**.

- **Newest first:** directory pages, safety checks and AI writing all start with the most recently listed tools (the date in each site's sitemap), then work back to older ones.
- **Never twice:** one rule (`api/app/services/same_tool.py`) decides whether two finds are the same tool. It treats `www.`, `/en`, `/home`, a trailing slash, tracking/affiliate tags and an `app.` sub-domain as the same link. The same site plus the same name ("Zocks" = "Zocks AI") also counts. The database refuses a second tool with the same key, and removed or rejected tools still count.
- **Free AI only:** Gemini free tier first, then OpenRouter `:free` models (paid models are never called). When a free allowance runs out, the pipeline pauses until it resets, so a large import is written over several days. Embeddings (duplicate-by-meaning check) also stay on Gemini's free tier (1,000/day): when that runs out the check pauses until reset; exact-link and same-tool checks still block every duplicate.
- **GitHub repos have their own section:** `/repos` and `/repos/<name>` (stars, forks, language, licence, last update). After restarting the worker, run `python scripts/backfill_repo_meta.py` once to fill any missing repo facts.

## Run locally

### API

```bash
cd api
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env               # then fill the keys (see docs/accounts-checklist.md)
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

- Health: http://localhost:8000/health · API docs: http://localhost:8000/docs
- Admin password: `python scripts/hash_password.py` → put the hash in `ADMIN_PASSWORD_HASH`

### Worker (needed for automation)

```bash
cd api
python scripts/run_worker.py         # restarts the worker automatically if it stops
```

Without the worker nothing is fetched, checked or listed automatically (admin "run now" buttons still work).

One-time full import of every directory page (newest first, polite pace, safe to stop and restart):

```bash
cd api
python scripts/backfill_directories.py
```

### Website

```bash
cd website
npm install
copy .env.example .env.local         # API_URL + SITE_URL
npm run dev
```

Open http://localhost:3000 (public) and http://localhost:3000/admin (dashboard).

### Tests

```bash
cd api && python -m pytest -q
cd website && npx eslint src && npx tsc --noEmit && npx next build
```

## Deploy

- **API + worker → Render** (or any Docker host): `render.yaml` defines both from `api/Dockerfile`; migrations run before each deploy. Fill the secrets in the Render dashboard. Note: Render background workers are a paid plan; Railway/Fly also work with the same Dockerfile (`arq app.queue.arq_worker.WorkerSettings` as the worker command).
- **Website → Vercel**: root directory `website`, env `API_URL` (your API URL) and `SITE_URL` (your domain).
- Database: Neon Postgres (pgvector). Queue: Upstash Redis.

## Project Brain

All implementation work must pass the Project Brain pipeline (classify → graph → memory → **plan approval** → execute → validate → review ≥ 90 → sync memory/graph). See `project-brain/system/workflow.md` and `.cursor/rules/project-brain.mdc`.

## Docs

- [Decisions](docs/decisions.md)
- [Categories](docs/categories.md)
- [Scraping rules](docs/scraping-rules.md)
- [Source terms](docs/source-terms.md)
- [Accounts checklist](docs/accounts-checklist.md)

## Blog (AI news roundups)

Admin → **Blog**: add keywords (topics). The worker writes up to `blog_posts_per_day` roundups a day from public AI news feeds and Hacker News, citing every source; clear posts publish automatically when `blog_auto_publish` is on, doubtful ones wait in admin Blog. Public pages: `/blog`, `/blog/<slug>`. Uses the same free AI allowance as tool listings (a paid Gemini key removes that limit).
