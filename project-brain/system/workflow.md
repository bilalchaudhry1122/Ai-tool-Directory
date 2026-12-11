# Execution pipeline (Stages 1–9)

Every implementation prompt follows this exactly.

## Stage 1 — Task classification

- Classify complexity: `low` / `medium` / `high`
- Classify type: `feature` / `bugfix` / `refactor` / `docs` / `config`
- Write to `tasks/active.md`

## Stage 2 — Graph retrieval

- Open `graph/graph.json`
- Find affected nodes and dependencies
- List affected modules, files, routes, APIs, components
- Do not load memory yet

## Stage 3 — Context loading

Load **only** relevant memory:

| Node kind | Load |
|-----------|------|
| Frontend | `memory/frontend.md` |
| API | `memory/api.md` + `memory/backend.md` |
| Database | `memory/database.md` |
| Cross-cutting | also `memory/patterns.md` / `dependencies.md` if graph touches them |

Never load unrelated memory files.

### Cache shortcut

At prompt start, read `cache/recent-context.md`.

- If related → may skip full graph retrieval and load from cache/recent files.
- If unrelated → full Stage 2.

## Stage 4 — Planning

- Produce plan per `system/planner.md`
- Save `cache/last-plan.md`
- Present plan and **wait for approval**
- No code before approval

## Stage 5 — Execution

- Implement approved plan only
- Follow `standards/general.md`
- No unrelated refactors
- Preserve architecture in `memory/architecture.md`

## Stage 6 — Static validation

- Syntax, imports, types, missing deps
- Fail → return to Stage 5
- Pass → Stage 7

## Stage 7 — AI review

- Score against `reviews/code-quality.md` (each area /100)
- Overall &lt; 90 → improve and re-review
- Overall ≥ 90 → Stage 8

## Stage 8 — Knowledge sync

- Incremental updates to affected `memory/*.md` only
- Update `graph/graph.json` (+ nodes/edges as needed)
- Append `tasks/completed.md` and `tasks/changelog.md`
- Overwrite `cache/recent-context.md` and `cache/recent-files.md`
- Clear/update `tasks/active.md`

## Stage 9 — Response

Return: what implemented, files changed, review scores, memory updated, graph updated yes/no.

## Failure

If any stage fails → log `tasks/failed.md` with reason + rollback. Do **not** update memory/graph or mark completed.
