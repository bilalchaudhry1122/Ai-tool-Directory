# Coding standards

## General

- Match existing style in the touched folder (`api/` vs `website/`).
- Prefer small, focused changes over drive-by refactors.
- No secrets in git; use `api/.env` (gitignored) and `.env.example` for names only.
- Do not invent APIs/tables that contradict `memory/` or `docs/` without updating the plan.

## API (`api/`)

- FastAPI + Pydantic v2
- Settings via `app/core/config.py` (`pydantic-settings`)
- One source module per file under `app/sources/`
- All sources emit `CandidateIn` (`app/sources/base.py`)
- Routes live under `app/api/`
- Keep health endpoint working

## Website (`website/`)

- Next.js App Router, TypeScript, Tailwind
- Week 1: placeholder only unless user explicitly starts Week 2 UI
- Prefer simple components; polish is Phase 2

## Docs

- Product decisions live in `docs/` (categories, scraping, terms)
- Project Brain memory is operational context for the agent — keep it incremental

## Testing minimum

- API: import app + hit `/health` (or TestClient) after backend changes
- Website: `npm run build` or lint after UI changes when practical
