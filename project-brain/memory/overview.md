# Overview

## Product

**AI Tools Directory** — Phase 1 MVP: discover AI tools, run safety/trust checks, generate listings with AI, auto-publish clear wins, auto-reject clear junk, send grey-zone tools to an admin approval queue. Public site shows published tools only.

## Timeline

4-week Phase 1. Week 1 = engine only. Frontend UI + admin start Week 2. Extra sources, blog, newsletter, polish → Phase 2.

## Current phase

**Week 1 complete; Week 2 public UI started.** Catalog site live on sample data. Next: trust checks + admin UI; then wire published tools.

## Tech stack

| Layer | Choice |
|-------|--------|
| API | FastAPI (Python) |
| Website | Next.js 16 + React 19 + TypeScript + Tailwind 4 |
| DB (planned) | Neon Postgres + pgvector |
| Queue (planned) | Upstash Redis |
| First source | Hacker News |
| Errors | Sentry (planned) |
| AI tracing | LangSmith (planned) |
| AI models | Gemini (primary + free embeddings), OpenRouter optional gateway, Groq backup, Anthropic red-flag |

## Repo layout

```
api/             FastAPI engine
website/         Next.js (placeholder)
docs/            Product decisions & rules
project-brain/   Agent memory, graph, pipeline
```

## Locked decisions

See `docs/decisions.md`. Do not reopen without explicit user request.
