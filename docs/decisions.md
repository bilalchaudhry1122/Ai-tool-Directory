# Project decisions (Week 1)

Record locked choices here so Week 2–4 work does not reopen them.

| Decision | Choice | Needed by | Notes |
|----------|--------|-----------|-------|
| First source | **Hacker News** | Week 1 | Show HN AI/LLM/GPT via Algolia |
| Second source | **GitHub** | Phase 1 | Repo search (AI/LLM/GPT); optional `GITHUB_TOKEN` |
| Categories | See `categories.md` | Week 1 | Fixed list for the AI classifier |
| API stack | **FastAPI (Python)** | Week 1 | Fits scraping, queue workers, and AI pipeline |
| Website stack | **Next.js + TypeScript + Tailwind** | Week 2 | Public site + admin dashboard in one app |
| Database | **Neon Postgres** (+ pgvector) | Week 1 | Free tier; enable pgvector for embeddings |
| Job queue | **Upstash Redis** | Week 1 | Free tier; BullMQ alternative via Python worker (arq/RQ later) |
| Error tracking | **Sentry** | Week 1 | Wire from foundation days |
| AI tracing | **LangSmith** | Week 1 account / Week 3 use | |
| Hosting (API) | TBD (Railway / Render) | Week 1 | Keep free/cheap for MVP |
| Hosting (website) | TBD (Vercel) | Week 2 | Natural fit for Next.js |
| Admin access | Single admin login | Week 2 | Expand later if needed |

## Day 1 status

- [x] Repo layout: `api/` + `website/`
- [x] Empty website app scaffolded (builds successfully)
- [x] API skeleton with health check and sources folder (`GET /health` returns ok)
- [x] Free-tier accounts for Week 1 wired (Neon, Upstash, Sentry, LangSmith, Gemini)
- [x] Category list agreed in `categories.md`
- [x] Scraping rules written
- [x] Source commercial terms notes started
- [x] First source chosen: Hacker News (stub in `api/app/sources/hackernews.py`)
