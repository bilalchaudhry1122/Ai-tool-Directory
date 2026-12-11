# Planner

Before any implementation, produce a plan with these fields:

1. **Goal** — one sentence outcome
2. **Classification** — complexity (low/medium/high) + type (feature/bugfix/refactor/docs/config)
3. **Affected modules** — from `graph/graph.json`
4. **Execution order** — ordered steps
5. **Estimated complexity** — brief
6. **Risk analysis** — what could break
7. **Testing strategy** — how we verify
8. **Rollback strategy** — how to undo
9. **Files that will change** — explicit list (no extras)

Save to `cache/last-plan.md`, present to the user, and **wait for approval**.

## Planning constraints for this repo

- Week 1 = engine only (`api/`). Do not build public UI/admin until Week 2 unless the user explicitly overrides the MVP plan.
- Prefer incremental foundation (DB → queue → source → duplicates) over jumping to AI pipeline.
- Respect `docs/scraping-rules.md` and `docs/decisions.md`.
- Do not change files outside the approved plan.
