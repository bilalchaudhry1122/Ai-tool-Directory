# Architecture

## High-level flow (target MVP)

```
Sources (HN → later GitHub)
  → Candidates (deduped)
  → Week 2 checks + trust score
  → Week 3 AI pipeline (classify, extract, categorize, describe, embed)
  → Week 4 decision engine
       → published | rejected | needs_review
  → Public website (published only)
  → Admin dashboard (control plane)
```

## Layers today

1. **API process** — FastAPI app (`api/app/main.py`)
2. **Config** — env via `app/core/config.py`
3. **HTTP routes** — `app/api/*`
4. **Sources** — `app/sources/*` (normalize to `CandidateIn`)
5. **Website** — Next.js App Router placeholder (`website/src/app`)

## Planned layers (not built yet)

- DB models + migrations (Postgres/pgvector)
- Job queue worker + scheduler (Redis)
- Check services (alive, reputation, Safe Browsing)
- Trust score aggregator
- AI pipeline steps + cost logging
- Decision engine + admin actions log
- Admin auth + dashboard routes in `website/`

## Tool statuses (from plan)

`candidate` | `needs_review` | `published` | `rejected` | `removed`

## Separation of concerns

- Engine logic stays in `api/`
- Public + admin UI stay in `website/` (same Next app, private admin area Week 2+)
- Product rules/docs in `docs/`
- Agent operational memory in `project-brain/memory/`
