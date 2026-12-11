# Scraping and content rules

We discover tools from public sources and read tool websites for facts. We do **not** build a copy of someone else's directory.

## Hard rules

1. **Respect `robots.txt`** before crawling a site. If disallowed, skip automated fetch and mark the candidate for manual/admin handling.
2. **Rate limit** every outbound fetch. Default starting point: max 1 request per domain every 2–3 seconds; backoff on 429/5xx.
3. **Cache pages** by canonical URL (and content hash when useful) so we never pay twice for the same page fetch or AI read.
4. **Never copy another site's descriptions.** Take name + link (+ short raw snippet for context). Week 3 writes an **original** description in our own words.
5. **No bulk scraping of Product Hunt / Reddit HTML** until commercial terms are cleared (see `source-terms.md`). Prefer official APIs where they exist.
6. **Identify ourselves** with a clear User-Agent string that includes project name and a contact email when we crawl.
7. **Store provenance.** Every candidate records source + found-at time so we can explain where a listing came from.

## What we store from a source

- Tool name
- Website URL (cleaned / canonicalised)
- Short raw text from the source post (not used as the public description)
- Source key and discovery timestamp

## What we generate ourselves (Week 3+)

- Public description
- Category and tags
- Structured price type
- Embeddings for duplicate / similar tools

## Review

Re-read this file before enabling any new source or crawler.
