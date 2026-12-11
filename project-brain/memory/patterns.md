# Patterns & conventions

## Source adapter pattern

- One file per source under `api/app/sources/`
- Implement async fetch → `list[CandidateIn]`
- Shared shape in `base.py` — do not invent per-source DB shapes at ingest

## Config pattern

- All secrets/config via env → `get_settings()` cached
- Document new env keys in `.env.example` and `docs/accounts-checklist.md`

## Status / decision pattern (planned)

- Persist reasons with every publish/reject/review decision
- Thresholds in config/DB settings, not hard-coded magic numbers (Week 4)

## Scraping / content

- Follow `docs/scraping-rules.md`: robots.txt, rate limit, cache, never copy descriptions

## Categories

- Closed list in `docs/categories.md`; one primary category per tool

## Agent / Project Brain

- Implementation only after plan approval
- Incremental memory updates only
- Graph stays in sync after accepted changes
