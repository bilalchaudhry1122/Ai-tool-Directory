# Plan — Complete MVP (Weeks 2–4) — AWAITING APPROVAL

Date: 2026-12-07

## 1. Goal
Finish the Phase 1 MVP end-to-end: trust checks → admin login/UI → AI listing pipeline → decision engine + review queue → public site on real published tools → deploy-ready.

## 2. Classification
complexity: **high** · type: **feature** (delivered as 4 sequential tasks, each run through Stages 5–8 separately, each logged in `tasks/completed.md`)

## 3. Affected modules (graph)
Task A: TrustChecks (new), Database, DbModels, Alembic, JobQueue, ApiApp, HealthRouter
Task B: AdminAuth (new), AdminApi (new), AdminDashboard (new, website), ApiApp, WebsiteApp
Task C: AiPipeline (new), DecisionEngine (new), Gemini, OpenRouter, LangSmith, JobQueue, Database
Task D: PublicApi (new), PublicFrontend, WebsiteHome/Tools/ToolDetail/Category, Seo, Deploy config

## 4. Execution order
**Task A — Trust checks (api)**
1. Alembic 0004: trust fields on candidates (trust_score, trust_breakdown, trust_status, robots_allowed, last_checked_at); `page_cache` table (url, content_hash, text, fetched_at)
2. `services/fetcher.py`: robots.txt-aware, per-domain rate limit, UA string, cache (per docs/scraping-rules.md)
3. `services/trust.py`: signals = HTTPS, domain age (RDAP), DNS/reachability, Google Safe Browsing, content sanity (title/pricing/privacy/contact), GitHub stars/age if github source; weighted score 0–100 + breakdown
4. arq job `run_trust_checks` (batch of unchecked candidates) + admin-triggerable endpoint
**Task B — Admin (api + website)**
5. Single-admin auth: env `ADMIN_EMAIL` + `ADMIN_PASSWORD_HASH` + `JWT_SECRET`; `/admin/login`, httpOnly cookie, dependency guard on all `/admin/*`
6. Admin API: candidates list/filter/detail, approve/reject, sources list/toggle/run-now, tools CRUD, pipeline runs, costs, settings (thresholds), activity log (new `activity_log` table, migration 0005)
7. Website `/admin/*` (Next.js, proxy-guarded): login, shell, candidates table + detail drawer, approval queue, sources, tools editor, pipeline runs, costs, settings, activity log. Built with ui-ux-pro-max + design-system + no-ai-design-slop + web-accessibility skills, matching the existing "living index" tokens
**Task C — AI pipeline + decision engine (api)**
8. `services/pipeline.py`: fetch page text (cached) → LLM extract facts → pick category from closed list (docs/categories.md) → write ORIGINAL description + tags + price_type → red-flag check; Gemini primary, OpenRouter/Groq fallback, every call logged to `ai_calls` + LangSmith; JSON-schema validated output
9. `services/decision.py`: rules on trust_score + AI confidence + red flags → `auto_publish` / `auto_reject` / `needs_review`; thresholds from settings table; creates `tools` row on publish, links candidate
10. Jobs: `run_pipeline` (batch), `recheck_published` (weekly trust re-check, flag/remove); cost guardrail (daily AI-call cap)
**Task D — Public site on real data + launch polish**
11. Public read API: `GET /public/tools`, `/public/tools/{slug}`, `/public/categories` (published only, paginated, search/filter); add `slug` column (migration 0006)
12. Website: replace `sample-tools.ts` with API fetches (Cache Components revalidate), loading/empty/error states, SEO (metadata, sitemap.xml, robots.txt, OG tags, JSON-LD), a11y pass, responsive pass
13. Deploy config: `api/Dockerfile`/`render.yaml` (web + worker), `website/.env.example`, README + docs update (CORS, env, runbook)

## 5. Estimated complexity
High: ~60–80 new/changed files; Task C is the riskiest (LLM output quality + cost).

## 6. Risk analysis
- LLM cost/runaway → daily cap + cheap model default + cached pages + batch limits
- Bad auto-publishes → conservative default thresholds; initial mode "review everything" until user flips auto-publish on
- Copying source text → prompt forbids; description written from extracted facts only; length/similarity check vs raw text
- Fetching sites → robots/rate-limit/UA; failures degrade to needs_review not crash
- Admin security → hashed password, httpOnly+SameSite cookie, login rate limit, no secrets in client
- Next.js 16 breaking changes → read `website/AGENTS.md` / bundled docs before writing website code
- Migrations on live Neon → additive only (new nullable columns/tables)

## 7. Testing strategy
pytest for trust scoring, decision rules, URL/robots logic, auth guard; smoke scripts against real Neon (like existing run_*_poll.py); `npm run build` + `lint` + `tsc`; run dev servers and click through admin + public flows; Stage 7 review score ≥ 90 per task.

## 8. Rollback strategy
Additive migrations with working `downgrade()`; each task is one commit-able unit (repo currently has zero commits — I will NOT commit unless asked); feature flags in settings (`pipeline_enabled`, `auto_publish_enabled`) default OFF.

## 9. Files that will change
New: api/app/services/{fetcher,trust,pipeline,decision}.py, api/app/api/{admin,auth,public}.py, api/app/core/{security,settings_store}.py, api/app/db/models/{page_cache,activity_log,app_setting}.py, api/alembic/versions/0004–0006, api/tests/*, api/scripts/run_trust.py + run_pipeline.py, api/Dockerfile, render.yaml, website/src/app/admin/**, website/src/app/{sitemap,robots}.ts, website/src/lib/api.ts, website/src/components/admin/**, website/.env.example
Edited: api/app/main.py, api/app/queue/{jobs,arq_worker}.py, api/app/core/config.py, api/app/api/health.py, api/requirements.txt, api/.env.example, website/src/app/{layout,page}.tsx, website/src/app/tools/**, website/src/app/categories/**, website/src/lib/{types,categories}.ts, README.md, docs/*, project-brain/** (sync)
Removed/retired: website/src/lib/sample-tools.ts (after Task D)


---

# Plan — Task E: Custom website sources (AWAITING APPROVAL)

Date: 2026-12-07 (added after A+B; Tasks C and D from the plan above are still pending)

## 1. Goal
Let the admin add whole-website links; the system crawls each site politely and saves the tools it links to as candidates, alongside the existing Hacker News + GitHub discovery.

## 2. Classification
complexity: **medium** · type: **feature**

## 3. Affected modules
SourceBase, IngestService, FetcherService, JobQueue, AdminApi, AdminDashboard (Sources page), Database (sources.config only — no migration)

## 4. Execution order
1. `sources/custom_site.py`: crawl one start URL — same-domain only, robots.txt-aware via existing fetcher, 2.5s per-domain delay, hard caps (max 40 pages, depth 2), SSRF guard reused. Extract outbound links to other domains + anchor/title as name. Skip social/infra/tracking domains (blocklist), skip links already seen. Emits `CandidateIn` (name + link + short snippet only; never descriptions).
2. Source rows: `type='custom_site'`, key `site:<domain>`, `config={start_url, max_pages, terms_confirmed, added_by}`.
3. Admin API: `POST /admin/sources/custom` (validates URL, requires `terms_confirmed=true`, one source per domain), `DELETE /admin/sources/{id}` for custom only, existing toggle/run-now reused.
4. Job `poll_custom_sites`: daily, runs every enabled custom source through `ingest_candidates` (exact + near-duplicate checks apply automatically).
5. Admin UI: "Add a website" form on Sources page (URL + checkbox "I checked this site's terms allow this") + remove button + last-run results.
6. Tests: link extraction, blocklist, same-domain/caps, robots-disallowed handling, API validation.

## 5. Estimated complexity
Medium (~8 files).

## 6. Risk analysis
- Terms of service: some sites forbid scraping → required confirmation checkbox, robots.txt always honoured (disallowed = skipped and reported), never copy descriptions (rules 4 and 5).
- Noisy candidates from list pages (ads, social, partner links) → blocklist + trust check + your review queue; AI "is this an AI tool?" filter arrives with Task C.
- Runaway crawl → page/depth caps, per-domain delay, per-run timeout.
- Dynamic (JavaScript-only) sites show few links → reported in run results, not hidden.

## 7. Testing strategy
Unit tests with sample HTML; live smoke on one site you provide; Playwright check of the Add-website form; lint/build.

## 8. Rollback strategy
Disable or delete the custom source rows; no schema change, so nothing to migrate back.

## 9. Files that will change
New: api/app/sources/custom_site.py, api/tests/test_custom_site.py
Edited: api/app/api/admin.py, api/app/queue/{jobs,arq_worker}.py, website/src/app/admin/(shell)/sources/page.tsx, website/src/app/admin/actions.ts, website/src/components/admin/forms.tsx, project-brain/** (sync)


## Task E — REVISION after studying the sites (2026-12-07, approved by user: "we have to fetch every new tool from there")

- Product Hunt skipped (user). Sources: Futurepedia + AI Kendra.
- Collection uses each site's **sitemap** (Futurepedia `sitemap_tools.xml`, 2,509 `/tool/*`; AI Kendra `sitemap.xml`, `/ai-tools/tool/*` + `/open-source/*`) instead of a blind crawl: only unseen tool pages are opened; from each we take the tool **name + its own website link** only.
- New table `source_items` (migration 0006) remembers every directory page already processed, so each page is fetched once ever. Per-run cap 40 pages/source, hourly → full backfill in ~3 days, then only new tools.
- Same politeness: robots.txt, 2.5s/domain, SSRF guard, contact UA.
- Admin: "Add a directory website" form (name, sitemap URL, tool-page path patterns, terms checkbox), remove, run now, progress (pages processed / found).
- Task C/D impact (for later approval detail): AI writes richer original sections (what it is, key features, who it's for, pricing, use cases, FAQ, alternatives) from the tool's OWN website; public site gains search, category browse, "new today", stats, alternatives — modelled on the studied sites' structure, not their content or branding.


---

# Plan — Task F: Full import + logos + redesign (AWAITING APPROVAL)

Date: 2026-12-07 · complexity: **high** · type: feature (backend throughput + public UI redesign)

## 1. Goal
(a) Bring in every tool listed on Futurepedia (~2,509 pages) and AI Kendra (~2,238) within about a day, not ~3 days. (b) Show each tool with its logo and website preview. (c) Redesign the public site as a mix of AI Kendra (dark search-first top, live counts, category sidebar with counts, sort pills, logo card grid) and Futurepedia (light rounded cards, tool page with logo header, preview image + Visit card, "Key takeaways" grid, category hub) — in our own colours and name, never their logos/text/images/ratings.

## 2. Affected modules
SourceDirectory, PollDirectoriesJob, TrustChecksJob, AiPipelineJob, FetcherService (icon/og:image meta), AiPipeline (logo_url/image_url into details), PublicApi (logo/image in cards), PublicFrontend + all public pages/components, globals.css tokens.

## 3. Execution order
1. Import: poll_directories runs sites concurrently (different domains, same 2.5 s/page politeness), saves progress every 100 pages, Redis lock so two runs never read the same site at once; one-off backfill script runs both sites now (~2 h).
2. Throughput: trust checks 200/run every 20 min (concurrency 8); AI pipeline 75/run every 20 min (concurrency 5); rate-limit (429) errors pause the batch without using up a tool's retries.
3. Logos + preview: from each tool's OWN homepage (apple-touch-icon / icon link / og:image), https only; stored in tools.details; backfill for live tools; exposed by /public.
4. Redesign (ui-ux-pro-max + no-ai-design-slop): dark header + hero (badge "Updated hourly · N tools", search, popular chips, stats row, "Just added" panel), light body; card grid component (logo, name, category, tagline, price + date + trust footer); /tools with left sidebar (categories with counts, price) + sort pills + pagination, mobile filter drawer; tool page (header card with logo/trust badge/tags, sticky Visit card with preview + price + share, Key takeaways grid, features cards, use cases, audience, pricing, FAQ accordion, alternatives grid); category pages + category hub on home. No fake ratings, no "featured/promoted" (we sell nothing).
5. Verify: pytest, lint, tsc, build, Playwright desktop + mobile screenshots, live import numbers.

## 4. Risks
- AI cost: est. ~$0.0005/tool → ~$2–2.50 for the whole import; daily cap decides speed (user choice).
- Gemini rate limits (unknown tier) → 429 pauses, resumes next run.
- Hotlinked logos can be missing/broken → letter fallback; https only; no-referrer.
- Being polite to directories: still 1 page / 2.5 s per site, robots.txt honoured, names + links only.

## 5. Rollback
Settings switches; source per_run config; UI is files only (no schema change; details JSONB).
