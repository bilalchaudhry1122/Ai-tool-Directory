# AI Tools Directory: what we still need, what it costs, and current problems

*Status as of 8 December 2026*

## A. What we don't have yet

| Item | Why we need it | Cost |
|---|---|---|
| Always-on hosting for the API and robots (Render: 1 web service + 1 worker) | The robots, safety checks, AI writer and blog stop whenever the development PC is off. Nothing was collected from 2–8 December for this reason. | About $14/month (2 × Starter plan at $7) |
| Website hosting (Vercel) | The public website | Free (Hobby plan) while testing; $20/month (Pro plan) for commercial use |
| Domain name (if we don't own one yet) | Public address and Google indexing | About $10–15/year |
| Paid Gemini API key (recommended) | Faster tool listings and room for the blog | About $0.0025 per tool listing and about $0.01 per blog post. The daily cap is set to $5/day while clearing the backlog, then $1/day, so at most about $30/month. |
| Blog keyword list, author name, image choice | Blog content | No cost (a decision from us) |
| Google Search Console | Gets pages into Google faster | Free |

## B. Paid items for the blog

The blog needs **nothing extra**: 1–2 posts a day fit inside the free AI allowance. The paid Gemini key is still recommended, because the blog and the tool listings share the same free allowance, so each slows the other down.

## C. Current problems

1. **The robots only run while the development PC is on.** Always-on hosting fixes this.
2. **Free AI limits slow the AI writer.**
   - About 4,000 found tools are still waiting for a safety check.
   - Google's free servers are sometimes "busy". These errors are retried automatically, but they slow things down.
3. **The free search-data allowance runs out every day.**
   - When it does, the near-duplicate check pauses. The exact-duplicate check keeps working, so nothing is listed twice.
   - 58 live tools don't have search data yet.
4. **Pages take 2–6 seconds to load during development**, because the database is far from the development PC. Hosting next to the database fixes this.
5. **26 tools are waiting for a human decision** in the admin Review queue.
6. ~~**The AI cost estimate in settings is about 5× too low** for paid prices.~~ Fixed 18 December: prices corrected, and a $10 monthly cap (with $1 kept for the blog) now covers every AI job.
7. **Some tool logos show as broken** (for example Facets). A fix is planned with the upcoming design update.

## Fixed on 8 December

- Week-1 test endpoints exposed unchecked and rejected sites without a login. They now require the admin login.
- 24 duplicate entries from before the duplicate guard were cleaned up.
- The mobile layout of two admin pages (Sources, How it works) was fixed.
- Safety checks were sped up from about 25–47 an hour to about 600 an hour.
