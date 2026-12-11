# Completed tasks

---
Task: Task J — Review queue cleared by hand + temporary-failure fixes (robots, cache, recheck, redirect pages)
Date: 2026-12-08
Type: bugfix
Files Changed: api/app/services/{fetcher,trust,pipeline}.py, api/app/queue/jobs.py, api/tests/test_temporary_failures.py, website/src/app/admin/(shell)/review/page.tsx
Modules Changed: Fetcher, TrustService, AiPipeline, RecheckJob, AdminDashboard
Review Score: 92 (arch 92, maint 92, read 91, intent 95, side-effects 92, scale 90, security 93)
Memory Updated: backend.md
Graph Updated: no (no new modules)
Note: user asked to list the authentic tools in the 113+ review queue. Root cause: robots.txt fetch failures under load were stored as "robots disallowed" forever (122 of 178 checks in one hour) and failed fetches were cached 7 days. Audit: 152 of 155 such sites actually allow robots. Fix: robots unknown != no; temporary failures retried (trust 3x, pipeline 3x), never cached; weekly recheck never removes a live tool on a temporary failure; one-hop "Redirecting" pages followed. Data: 247 tools sent back through the line (incl. 11 wrongly rejected as risky). Hand review (actor "admin (hand review with Claude)"): 31 published (19 AI drafts + 10 hand-written for JS-only sites, facts checked against GitHub homepages + 2), 10 rejected (non-tools, duplicates), 5 left for the user (sites unreadable). Live 165 -> 229. 50 pytest pass.
---

---
Task: Task I — Separate GitHub repos section (/repos) + free-only embeddings fix
Date: 2026-12-08
Type: feature
Files Changed: api/app/api/{public,admin}.py, api/app/services/{trust,embeddings,ingest}.py, api/app/core/config.py, api/scripts/backfill_repo_meta.py, api/tests/{test_trust,test_free_mode}.py, website/src/{lib/{types,api,format,admin-types}.ts,components/{listing-detail,tool-card,tool-browser,icons,site-header,site-footer}.tsx,app/(site)/{page.tsx,repos/page.tsx,repos/[slug]/page.tsx,tools/[slug]/page.tsx},app/sitemap.ts,app/admin/(shell)/tools/[id]/page.tsx}
Modules Changed: PublicApi, AdminApi, TrustService, EmbeddingsService, IngestService, ListingDetail, ToolCard, ToolBrowser, WebsiteRepos, WebsiteRepoDetail, WebsiteHome, WebsiteLayout, Seo
Review Score: 91 (arch 92, maint 91, read 91, intent 94, side-effects 90, scale 90, security 92)
Memory Updated: backend.md, frontend.md
Graph Updated: yes
Note: user asked "make a different section for github repo tools repositories". A listing is a repo when its same-tool key starts with github.com/. /tools shows only tools; /repos (newest / most stars / A–Z, category filter) shows only repos; repo pages live at /repos/<slug> with stars, forks, language, licence, last code update; wrong-section links redirect. Also found the import silently using PAID OpenRouter embeddings after Gemini's free 1,000/day embeddings ran out (15 small calls) — now free mode pauses embeddings until reset instead. 43 pytest pass; tsc ok; Playwright desktop+mobile all 200, no overflow/errors.
---

---
Task: Task H — Newest on top (source listing date) + faster AI pipeline toward 1,000 tools
Date: 2026-12-08
Type: feature
Files Changed: api/app/db/models/tool.py, api/alembic/versions/0009_tool_listed_at.py, api/app/services/publishing.py, api/app/api/public.py, api/app/queue/{jobs,arq_worker}.py, website/src/{lib/types.ts,components/tool-card.tsx,app/(site)/page.tsx,app/(site)/tools/[slug]/page.tsx}
Modules Changed: DbModels, Alembic, PublishingService, PublicApi, AiPipelineJob, WorkerEntry, ToolCard, WebsiteHome, WebsiteToolDetail
Review Score: 91 (arch 92, maint 91, read 92, intent 93, side-effects 90, scale 90, security 92)
Memory Updated: backend.md, database.md, frontend.md
Graph Updated: no (no new modules)
Note: user goal "at least 1000 tools, newest on top, oldest down". Verified /public/tools ordered by listed_at desc; Playwright desktop+mobile 200, no overflow/errors.
---

---
Task: Task G — Same tool never listed twice + newest listings first
Date: 2026-12-08
Type: feature
Files Changed: api/app/services/{same_tool,ingest,pipeline,publishing,trust}.py, api/app/sources/{directory,base,url_normalize}.py, api/app/db/models/{tool,candidate}.py, api/alembic/versions/0008_same_tool_identity.py, api/app/api/admin.py, api/tests/test_same_tool.py, website/src/{lib/admin-types.ts,app/admin/(shell)/{sources/page,candidates/[id]/page}.tsx}
Modules Changed: SameToolService, IngestService, AiPipeline, PublishingService, TrustService, DirectorySource, DbModels, Alembic, AdminApi, AdminDashboard
Review Score: 92 (arch 93, maint 92, read 91, intent 94, side-effects 91, scale 90, security 93)
Memory Updated: backend.md, database.md, frontend.md
Graph Updated: yes
Note: user asked "latest tools first, then older; once added can't be added again". Live check: 0 duplicate tools, 0 cross-source candidate dupes; 35 legacy HN slash-twins auto-rejected by pipeline. First import batch after restart: 100 pages -> 70 new finds, 30 skipped as already known; order Futurepedia 30->25 Nov, AI Kendra 7->6 Dec (continuing from the newest already read).
---

---
Task: Task F — Full directory import + free AI mode + logos + public redesign
Date: 2026-12-07
Type: feature
Files Changed: api/app/sources/directory.py, api/app/queue/{jobs,arq_worker}.py, api/scripts/{backfill_directories,run_worker}.py, api/app/services/{llm,embeddings,pipeline,fetcher}.py, api/app/core/config.py, api/app/api/public.py, api/tests/test_free_mode.py, website/src/{app/globals.css,app/(site)/**,components/{site-header,site-footer,search-field,tool-card,tool-browser,tool-logo,page-band,share-button,icons}.tsx,lib/{types,api,format}.ts}, website/src/app/admin/(shell)/sources/page.tsx
Modules Changed: DirectorySource, BackfillScript, LlmService, AiPipeline, PublicApi, PublicFrontend, WebsiteHome, WebsiteTools, WebsiteToolDetail, WebsiteCategory, WebsiteLayout, ToolBrowser, ToolCard
Review Score: 91 (arch 91, maint 90, read 92, intent 93, side-effects 90, scale 90, security 92)
Memory Updated: backend.md, frontend.md, database.md
Graph Updated: yes
Note: user chose free AI only + "dark top, light content". Playwright: all pages 200 desktop+mobile, no overflow, no broken images (logos lazy-load), no console errors; next build ok.
---

---
Task: Task D — Public site on real data + SEO + deploy files
Date: 2026-12-07
Type: feature
Files Changed: api/app/api/public.py (multi-word search, alternatives fallback), website/src/{lib/{api,types,format}.ts,app/(site)/{page,layout}.tsx,app/(site)/tools/{page,[slug]/page}.tsx,app/(site)/categories/[slug]/page.tsx,app/{sitemap,robots,layout}.ts(x),components/{tool-row,search-field,category-index,site-footer}.tsx}, website/.env.example, api/{Dockerfile,.dockerignore}, render.yaml, README.md; removed website/src/lib/sample-tools.ts
Modules Changed: PublicApi, PublicFrontend, WebsiteHome, WebsiteTools, WebsiteToolDetail, WebsiteCategory, WebsiteLayout, Seo, Deploy
Review Score: 91 (arch 92, maint 91, read 92, intent 93, side-effects 90, scale 89, security 92)
Memory Updated: frontend.md, api.md, backend.md
Graph Updated: yes
Note: 'use cache' + cacheLife('minutes') data layer; header wrapped in Suspense (usePathname on dynamic route); /tools/[slug] not-found streams (200 + noindex)
---

---
Task: Task C — AI listing pipeline + decision engine + automation on
Date: 2026-12-07
Type: feature
Files Changed: api/app/services/{llm,decision,pipeline}.py, api/app/api/{admin,public}.py, api/app/db/models/{tool,candidate}.py, api/alembic/versions/0007_listing_details.py, api/app/queue/{jobs,arq_worker}.py, api/scripts/run_worker.py, api/tests/test_decision.py, website/src/{lib/admin-types.ts,app/admin/actions.ts,components/admin/{ui,forms,candidate-list}.tsx,app/admin/(shell)/{page,pipeline/page,candidates/[id]/page,tools/[id]/page,help/page,settings/page}.tsx}
Modules Changed: LlmService, AiPipeline, DecisionEngine, AiPipelineJob, RecheckPublishedJob, AdminApi, AdminDashboard, WorkerEntry
Review Score: 91 (arch 92, maint 90, read 91, intent 93, side-effects 90, scale 90, security 91)
Memory Updated: backend.md, api.md, database.md, frontend.md
Graph Updated: yes
Note: user asked for full automation -> pipeline/auto-publish/auto-reject switched ON (logged in activity). Live: 13 published, ~$0.0005/tool. Fixes found live: Gemini call had no timeout (now 60s + 240s per item), Redis 1s connect timeout crashed worker (now 10s + retries + run_worker.py supervisor), AI 503s now retried up to 3x instead of review, duplicate check moved before AI call.
---

---
Task: Task E — Directory sources via sitemaps (Futurepedia, AI Kendra) + admin add-website
Date: 2026-12-07
Type: feature
Files Changed: api/app/sources/{directory,url_normalize}.py, api/app/services/fetcher.py, api/app/db/models/{source_item,__init__}.py, api/alembic/versions/0006_directory_sources.py, api/app/queue/{jobs,arq_worker}.py, api/app/api/admin.py, api/scripts/run_directory.py, api/tests/test_directory.py, website/src/{app/admin/actions.ts,components/admin/{forms,candidate-list}.tsx,app/admin/(shell)/{sources,help,page}.tsx,lib/admin-types.ts}, docs/source-terms.md
Modules Changed: SourceDirectory, PollDirectoriesJob, FetcherService, AdminApi, AdminDashboard, Database
Review Score: 92 (arch 93, maint 92, read 92, intent 91, side-effects 92, scale 91, security 92)
Memory Updated: backend.md, database.md, api.md, frontend.md
Graph Updated: yes
Note: plan revised after site study (sitemap instead of crawl; migration 0006 added) — approved by user
---

---
Task: Task B — Admin (single-admin auth, admin API, /admin UI, migration 0005)
Date: 2026-12-07
Type: feature
Files Changed: api/app/{core/security.py,api/admin.py,api/admin_auth.py,services/{publishing,settings_store,activity}.py,db/models/{activity_log,app_setting,tool,constants}.py,main.py,core/config.py}, api/alembic/versions/0005_admin_tables.py, api/scripts/hash_password.py, api/tests/*, website/src/{proxy.ts,app/layout.tsx,app/not-found.tsx,app/(site)/**,app/admin/**,components/admin/**,lib/admin-*.ts}, website/.env.example
Modules Changed: AdminAuth, AdminApi, Security, PublishingService, SettingsStore, ActivityService, AdminDashboard, WebsiteLayout (route groups)
Review Score: 91 (arch 91, maint 91, read 92, intent 93, side-effects 91, scale 90, security 93)
Memory Updated: backend.md, api.md, database.md, frontend.md
Graph Updated: yes
Note: moved public pages into app/(site)/ route group (not in plan; needed so admin has no public chrome)
---

---
Task: Task A — Trust checks (fetcher, trust scoring, hourly job, migration 0004)
Date: 2026-12-07
Type: feature
Files Changed: api/app/services/{fetcher,trust}.py, api/app/db/models/{page_cache,candidate,__init__}.py, api/alembic/versions/0004_trust_checks.py, api/app/queue/{jobs,arq_worker}.py, api/app/api/discovery.py, api/app/core/config.py, api/scripts/run_trust.py, api/tests/test_trust.py, api/requirements.txt, api/.env.example
Modules Changed: FetcherService, TrustService, TrustChecksJob, DbModels, Alembic, JobQueue, DiscoveryApi, ApiConfig
Review Score: 92 (arch 92, maint 91, read 92, intent 95, side-effects 93, scale 90, security 93)
Memory Updated: backend.md, database.md, api.md
Graph Updated: yes
---

---
Task: Add GitHub discovery source
Date: 2026-12-02
Type: feature
Files Changed: api/app/sources/github.py, api/app/queue/*, api/app/core/config.py, api/alembic/versions/0003_*, api/scripts/run_github_poll.py, docs/*
Modules Changed: SourceGitHub, JobQueue, IngestService, ApiConfig
Review Score: 93
Memory Updated: backend.md
Graph Updated: yes
---

---
Task: Week 2 public website UI (living index, sample data)
Date: 2026-12-02
Type: feature
Files Changed: website/src/app/**, website/src/components/**, website/src/lib/**
Modules Changed: WebsiteApp, WebsiteHome, WebsiteLayout, WebsiteTools, WebsiteToolDetail, WebsiteCategory
Review Score: 92
Memory Updated: frontend.md, overview.md
Graph Updated: yes
---

---
Task: OpenRouter wiring + embedding similarity dedupe (deferred Week 1)
Date: 2026-12-02
Type: feature
Files Changed: api/app/core/openrouter_client.py, api/app/services/embeddings.py, api/app/services/dedupe.py, api/app/services/ingest.py, api/app/api/health.py, api/app/core/config.py, api/app/db/models/*, api/alembic/versions/0002_*, api/scripts/smoke_embeddings.py, *.env.example
Modules Changed: OpenRouter, EmbeddingsService, DedupeService, IngestService, HealthRouter, Database, ApiConfig
Review Score: 93
Memory Updated: backend.md, database.md, api.md, dependencies.md, overview.md
Graph Updated: yes
---

---
Task: Complete Week 1 — HN fetcher, ingest, exact dedupe, scheduled poll, discovery APIs
Date: 2026-12-02
Type: feature
Files Changed: api/app/sources/*, api/app/services/*, api/app/queue/*, api/app/api/discovery.py, api/app/main.py, api/scripts/run_hn_poll.py, docs/*
Modules Changed: SourceHackerNews, JobQueue, Database, ApiApp
Review Score: 92
Memory Updated: backend.md, api.md, overview.md
Graph Updated: yes
---

---
Task: Job queue (arq) + dummy scheduled heartbeat job
Date: 2026-12-01
Type: feature
Files Changed: api/requirements.txt, api/app/queue/jobs.py, api/app/queue/arq_worker.py, api/app/worker.py, api/app/api/health.py, api/scripts/run_dummy_job.py, api/README.md
Modules Changed: JobQueue, DummyHeartbeatJob, WorkerEntry, HealthRouter
Review Score: 93
Memory Updated: backend.md, dependencies.md, api.md, overview.md
Graph Updated: yes
---

---
Task: Alembic setup + first schema migration (6 core tables)
Date: 2026-12-01
Type: feature
Files Changed: api/app/db/**, api/alembic/**, api/requirements.txt, api/README.md, api/scripts/verify_schema.py
Modules Changed: Database, DbModels, Alembic, DbSession
Review Score: 94
Memory Updated: database.md, backend.md, dependencies.md, overview.md
Graph Updated: yes
---

---
Task: Connect Gemini API key (client verify + /health)
Date: 2026-12-01
Type: feature
Files Changed: api/requirements.txt, api/app/core/gemini_client.py, api/app/api/health.py, api/scripts/gemini_test.py
Modules Changed: Gemini, HealthRouter
Review Score: 93
Memory Updated: backend.md, api.md, dependencies.md, overview.md
Graph Updated: yes
---

---
Task: Connect LangSmith (tracing env + client verify + /health)
Date: 2026-12-01
Type: feature
Files Changed: api/requirements.txt, api/app/core/langsmith_client.py, api/app/main.py, api/app/worker.py, api/app/api/health.py, api/scripts/langsmith_test.py
Modules Changed: LangSmith, ApiApp, WorkerEntry, HealthRouter
Review Score: 94
Memory Updated: backend.md, api.md, dependencies.md, overview.md
Graph Updated: yes
---

---
Task: Integrate Sentry SDK (errors only) for API + worker; test event
Date: 2026-12-01
Type: feature
Files Changed: api/requirements.txt, api/app/core/sentry.py, api/app/main.py, api/app/worker.py, api/app/api/health.py, api/scripts/sentry_test_event.py
Modules Changed: Sentry, ApiApp, WorkerEntry, HealthRouter
Review Score: 94
Memory Updated: backend.md, api.md, dependencies.md, overview.md
Graph Updated: yes
---

---
Task: Confirm Redis via REDIS_URL (PING + /health check)
Date: 2026-12-01
Type: feature
Files Changed: api/requirements.txt, api/app/queue/__init__.py, api/app/queue/redis_client.py, api/app/api/health.py, api/.env (normalized REDIS_URL)
Modules Changed: RedisClient, JobQueue, HealthRouter
Review Score: 93
Memory Updated: backend.md, api.md, dependencies.md, overview.md
Graph Updated: yes
---

---
Task: Connect Postgres via DATABASE_URL (SQLAlchemy + /health check)
Date: 2026-12-01
Type: feature
Files Changed: api/requirements.txt, api/app/db/__init__.py, api/app/db/session.py, api/app/api/health.py
Modules Changed: Database, DbSession, HealthRouter, ApiConfig
Review Score: 94
Memory Updated: database.md, backend.md, api.md, dependencies.md
Graph Updated: yes
---

---
Task: Initialize Project Brain and enforce pipeline via Cursor rule
Date: 2026-11-30
Type: config
Files Changed: project-brain/**, .cursor/rules/project-brain.mdc
Modules Changed: ProjectBrain, Graph, Memory, Tasks, Cache, Standards, Reviews
Review Score: 95
Memory Updated: all memory/* (initial seed)
Graph Updated: yes
---

---
Task: Week 1 Day 1 groundwork scaffold (pre-brain)
Date: 2026-11-30
Type: feature
Files Changed: api/**, website/**, docs/**, README.md, .gitignore, .env.example
Modules Changed: ApiApp, WebsiteApp, Docs*
Review Score: n/a (pre-brain)
Memory Updated: seeded on brain init
Graph Updated: yes (initial)
---
