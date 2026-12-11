# Frontend

## Status

**Public UI on real data** (Task D, `/public` API). **Admin UI live** (real API).

## Stack

- Next.js 16 App Router (`website/`) — Cache Components + Partial Prefetching on
- React 19, TypeScript
- Tailwind CSS 4 (`@theme` tokens in `globals.css`)
- Fonts: **Syne** (display) + **Source Sans 3** (body)

## Visual thesis

Public site (Task F redesign, 2026-12-07, user chose "dark top, light content"): dark ink header/hero/page bands/footer (`--ink #0b1117`, grid texture `.ink-grid`) + light body (`--background #f5f7f9`, white rounded `.card`), teal signal `#0F766E` / bright `#2dd4bf` on dark. Logo card grids. Mix of AI Kendra (search-first dark top, live counts, category sidebar with counts, sort pills) and Futurepedia (rounded cards, tool page with logo header, sticky Visit/preview card, Key takeaways) — never their logos, text, images or ratings. No fake ratings or "featured".
Admin keeps the original living-index look (stone, dense tables).

## Routes / pages

| Route | File | Notes |
|-------|------|-------|
| `/` | `src/app/(site)/page.tsx` | Dark hero (badge, search, popular chips, stats, "Just added" panel) + category hub cards (count, 3 sample logos; empty = "None listed yet") + recently added (12) + free/open source (6) + how listings are made |
| `/tools` | `src/app/(site)/tools/page.tsx` | PageBand + `ToolBrowser` (sidebar categories w/ counts, multi-select price, sort pills, 24/page, mobile `<details>` filters) |
| `/tools/[slug]` | `src/app/(site)/tools/[slug]/page.tsx` | Header card (logo, trust badge, tags), Key takeaways 2x2, what it is, features, use cases, who it's for, pricing, FAQ, sticky preview + Visit + Share card, alternatives grid, JSON-LD |
| `/categories/[slug]` | `src/app/(site)/categories/[slug]/page.tsx` | PageBand + `ToolBrowser fixedCategory` |
| `/sitemap.xml` `/robots.txt` | `src/app/{sitemap,robots}.ts` | SITE_URL env; /admin disallowed |
| layout | `src/app/(site)/layout.tsx` | Header (in Suspense, usePathname) + footer |

## Components

`site-header` (dark), `site-footer` (dark), `search-field` (tone dark/light), `tool-card` (ToolCard/ToolGrid/ApiDown), `tool-browser`, `tool-logo` (client: ToolLogo letter fallback, ToolPreview hides on error; hotlinked with no-referrer), `page-band`, `share-button`, `icons`. Removed: tool-row, category-index.

## Data

- `lib/categories.ts` — closed list from `docs/categories.md`
- `lib/api.ts` — server-only fetch to `API_URL` with `'use cache'` + `cacheLife('minutes')` (lists never throw: `error` flag -> `ApiDown` notice); `getTool` null -> notFound
- `lib/types.ts` ToolCard/ToolFull/PublicStats; `lib/format.ts` price/trust labels
- Env: `API_URL`, `SITE_URL` (website/.env.example)

## Admin (Task B)

- Route groups: `(site)` = public chrome (header/footer); `admin/(shell)` = sidebar shell; `admin/login` standalone. Root layout has no chrome.
- Auth: server action `loginAction` -> API `/admin/login` -> httpOnly `admin_session` cookie on the website origin. `src/proxy.ts` optimistic redirect; `lib/admin-api.ts adminFetch` sends Bearer, 401 -> `/admin/login?expired=1`. Browser never calls the API. Env `API_URL` (server only).
- cacheComponents rule: every cookie/searchParams read sits inside `<Suspense>`; `AdminNav` (usePathname) wrapped too.
- Sources page: per-directory progress (pages read / tools found / no link / blocked) + `AddDirectoryForm`.
- Transparency: `Explainer` box on every page, plain status labels with hover hints, `/admin/help` glossary.
- Pages: overview, candidates (+[id] approve/reject/recheck), review queue, tools (+[id] edit/remove), sources, pipeline, costs, activity, settings (+maintenance cleanup).
- Forms: `components/admin/forms.tsx`; actions echo `values` back because React 19 resets uncontrolled forms after an action.
- Design: same tokens; dense tables, status = dot + word (never color alone), 44px targets.
- E2E verified with Playwright+Edge (login, bad login, cookie flags, pages, mobile no overflow, logout).

## Admin additions (Task C)

- Candidate detail: `DecisionBox` (outcome, reasons, AI confidence, copy %, model) + "Write listing with AI now"
- Tool detail: AI-written sections sidebar, "Publish now" for drafts, "View on site" when live
- Overview: pipeline breakdown + AI spend vs daily cap bar; Pipeline page: step result column + "Process 10 now"

## Admin additions (Task F/G)

- Sources: "pages removed by the site" (gone) count; explainer covers newest-first, no-duplicates rule and the full-import script.
- Candidate detail: "Found by us", "Listed by the source" (listed_at), "Same-tool key" (dedupe_key).
- Public dates = `listed_at` (when the tool was listed on the web), full date with year; home sections renamed "Newest tools".


## GitHub repos section (Task I, 2026-12-08)

- `/repos` (`app/(site)/repos/page.tsx`) = `ToolBrowser kind="repo"` (sorts newest / most stars / A–Z, no price filter). `/tools` = `kind="tool"`.
- One listing page component: `components/listing-detail.tsx` (`ListingDetailPage`, `listingMetadata`) used by `/tools/[slug]` and `/repos/[slug]`; wrong section → `permanentRedirect(listingPath(t))` (streams as an instant meta refresh). Canonical = `listingPath`.
- `listingPath(t)` in `lib/format.ts` is the only place that builds a listing URL (cards, home, sitemap, admin "View on site").
- `RepoCard` (in `tool-card.tsx`): owner avatar, owner/name, stars, language, archived, date. Repo pages show repo facts instead of Pricing, "View on GitHub", "Similar repos".

## Blog (Task K, 2026-12-08)

- `/blog` (topic chips from `keywords`, 12/page) and `/blog/[slug]` (article card + "How this post was made" aside, per-point "Source:" links, sources list, Tools to try `ToolGrid`, More from the blog). `components/blog-card.tsx`. `getPosts` / `getPost` in `lib/api.ts`. Header + footer + sitemap include the blog.
- Admin `/admin/blog`: blog settings form (own form, `saveBlogSettings`), keywords (add, on/off, Write now, delete), posts with status tabs; `/admin/blog/[id]` preview + checks + Publish / Reject (take down). Status label `draft` = "Waiting for you".
- After adding server actions, the Turbopack dev server sometimes keeps a stale actions module (`... .bind` of undefined): restart `next dev`.
