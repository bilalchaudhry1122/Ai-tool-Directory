# AI Tools Directory — Status (plain English)

**Last updated:** 2 December 2026

This note explains what is already built, what each piece does in everyday language, and what is still left. No deep technical jargon.

---

## The product in one sentence

We are building a website that lists AI tools people can trust — found automatically from places like Hacker News and GitHub, checked for safety, described clearly, then shown on a public site.

---

## What is already implemented

### 1. The “engine” (backend)

A small server that does the behind-the-scenes work: talks to the database, runs scheduled jobs, and stores tools we discover.

**What it’s doing:** Keeps the system running and healthy. You can ask it “are you OK?” and it reports database, job queue, and AI connections.

---

### 2. The database (memory)

A cloud database that remembers:

- Where tools came from (Hacker News, GitHub)
- Tools we found but have **not** published yet (“candidates”)
- A place for **published** tools (ready later)
- History of each search run (“we looked at HN today and found X new ones”)

**What it’s doing:** Permanent storage so we don’t lose discoveries and don’t treat the same tool as new every time.

---

### 3. Automatic discovery — Hacker News

Hacker News is a popular tech/startup site. People post “I built this” (Show HN).

**What it’s doing:**

- About every 4 hours, the system searches recent Show HN posts about AI / LLM / GPT
- Saves name + website link into the database as candidates
- Skips exact duplicates (same website already stored)
- Skips “near duplicates” (same product, slightly different link) using AI embeddings

---

### 4. Automatic discovery — GitHub

GitHub is where developers publish code projects.

**What it’s doing:**

- About every 4 hours (at a different time than HN), searches recently created repos that look AI-related
- Prefers the project’s real website if listed; otherwise uses the GitHub page
- Saves them as candidates the same way, with the same duplicate checks
- Uses your GitHub token so searches don’t get blocked as quickly

**Smoke test result (example):** First run found ~100 and saved ~99 new; second run saved 0 new (duplicates caught correctly).

---

### 5. Embeddings (“similarity memory”)

Embeddings turn text (name + link + short description) into a fingerprint of meaning.

**What it’s doing:** Helps answer: “Is this basically the same tool we already have, even if the URL is different?”  
If it’s too similar, we skip it.  
(Uses OpenRouter when your key is set; otherwise Gemini.)

---

### 6. Monitoring & AI accounts connected

| Piece | Everyday meaning |
|--------|------------------|
| Sentry | Alerts if the server crashes |
| LangSmith | Ready to track AI work later |
| Gemini | Backup AI / free embeddings path |
| OpenRouter | Main path for embeddings today |
| Redis job queue | Runs timed jobs without you clicking “go” |

---

### 7. Public website (looks real, data is still demo)

A nice catalog site with:

- Home page (brand + search + “just launched” + categories)
- Browse / filter tools
- Tool detail pages
- Category pages

**What it’s doing right now:** Shows a **hand-written demo list** so we could design the site early.

**What it is NOT doing yet:** It does **not** show the tools automatically found from Hacker News or GitHub. Those sit in the database waiting for the “check → write → publish” steps.

---

## How things flow today (simple picture)

```text
Hacker News  ──┐
               ├──► Find tools ──► Save as candidates (with duplicate checks)
GitHub       ──┘

Website ──► Still shows demo/sample tools only
```

---

## What is left

### Finish Week 2

- **Safety / trust checks** (e.g. is this website shady?)
- **Admin login** — one private area for you
- **Admin screens** — see candidates, approve or reject grey-area tools

### Week 3 — AI listing pipeline

- Read enough about each candidate to understand it (without copying another site’s marketing text)
- Pick a category (Coding, Writing, Image Generation, etc.)
- Write an **original** short description
- Decide: auto-publish, auto-reject, or send to admin for review
- Move good ones into the real “published tools” list

### Week 4 — Close the loop

- Connect the website to **published** tools from the database (remove demo list)
- Polish loading/empty states and basic SEO
- Put API + website online (hosting) so it runs 24/7

### Later (Phase 2 — after the MVP works)

- More sources (Product Hunt, Reddit, etc.)
- Blog, newsletter, extra polish

---

## Important distinction (easy)

| Question | Answer today |
|----------|----------------|
| Are we finding tools automatically? | **Yes** — HN + GitHub → database |
| Do those tools appear on the website? | **Not yet** — website still uses demo data |
| When will the site show real tools? | After trust checks + AI publish pipeline + wiring the site to published tools |

---

## Bottom line

**Done:** A working finder that quietly collects AI tools from Hacker News and GitHub into a database without flooding you with duplicates, plus a public website design that currently shows sample tools.

**Left:** Safety checks, admin review, AI-written listings, auto publish/reject, and connecting the website to real published tools so the whole product works end-to-end.
