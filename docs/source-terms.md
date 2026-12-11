# Source and API commercial terms (Week 1 notes)

We do **not** need final legal opinions to start, but we should know which sources are safe for MVP launch. Update this file as you read each ToS.

| Source / API | Planned use | Terms checked? | MVP-safe? | Notes |
|--------------|-------------|----------------|-----------|-------|
| **Hacker News** (Algolia HN Search) | First discovery source | ☑ Read | Yes for read-only discovery | Using `search_by_date` + `show_hn`; no key; no HTML scrape |
| **GitHub** (Search repositories API) | Phase 1 discovery | ☑ Read | Yes with ToS + rate limits | Prefer API; optional PAT for higher limits; no HTML scrape |
| **Product Hunt** | Phase 2 | ☐ Read | Often restricted | Check API access and commercial use before building |
| **Reddit** | Phase 2 | ☐ Read | Restricted for many commercial uses | Prefer official API; avoid bulk scrape |
| **AI Kendra** (aikendra.com) | Custom website source (Task E) | Partly (2026-12-07) | Probably, name + link only | robots.txt allows `/`; `ai-train=no` signal (we do not train). Terms page found no scraping clause by keyword search — not a legal review. |
| **Futurepedia** (futurepedia.io) | Custom website source (Task E) | Partly (2026-12-07) | Probably, name + link only | robots.txt allows tool pages, blocks `/app/`, `/search/`, sort/filter URLs. Terms page: no scraping clause found by keyword search — not a legal review. Has `sitemap_tools.xml`. |
| **There's An AI For That** | Custom website source (Task E) | No — site returns 403 to our bot, including its terms page | Not recommended | Active bot blocking; do not crawl. Revisit only with permission. |
| **Product Hunt** (website) | Custom website source (Task E) | No — site returns 403 to bots | No for HTML; use official API | Per rule 5, no HTML scraping until terms are cleared. Use the official API (developer token; ask about commercial use). |
| **Google Safe Browsing** | Week 2 safety check | ☐ Read | Free Lookup API has limits | Plan notes move to Web Risk when commercial |
| **URLhaus / PhishTank** | Week 2 reputation | ☐ Read | Usually OK for abuse checks | Confirm redistribution rules for any cached data |
| **RDAP / WHOIS** | Domain age | ☐ Read | Generally OK for lookups | Cache results; do not hammer |
| **Wayback Machine** | First-seen signal | ☐ Read | Check rate / bulk rules | Light use only |
| **Tranco** | Popularity signal | ☐ Read | Check list license | |

## Actions for Day 1–2

1. Open HN Algolia API docs and confirm read-only use for discovery is fine.
2. Skim Google Safe Browsing / Web Risk pricing and ToS so Week 2 is not blocked.
3. Skim Product Hunt and Reddit commercial terms and mark them Phase 2 if unclear.
4. Prefer **API over HTML scrape** for every source we enable.

## Attribution

When we show or log source provenance, keep the original source name (e.g. “Found on Hacker News”).
