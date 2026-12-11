# Code quality review rubric

Score each area 0–100 after Stage 5–6. Overall is the average (or lowest if a hard fail).

| Area | What to check |
|------|----------------|
| Architecture | Fits layers in `memory/architecture.md`; no wrong-layer leaks |
| Maintainability | Clear modules; no dead code introduced; easy to extend |
| Readability | Names, structure, comments only where needed |
| Intent matching | Implements approved plan only |
| Side effects | No unrelated file churn; no broken existing paths |
| Scalability | OK for MVP volume; no obvious N+1 / unbounded scrapes |
| Security | No secrets committed; env usage; scrape/rate-limit awareness |
| Overall | Gate: must be ≥ 90 to proceed to Stage 8 |

## Hard fails (cap Overall below 90)

- Secrets or `.env` committed
- Changing files outside the approved plan without re-approval
- Skipping duplicate/safety rules when touching discovery/publish paths
- Copying third-party site descriptions into public listing fields
