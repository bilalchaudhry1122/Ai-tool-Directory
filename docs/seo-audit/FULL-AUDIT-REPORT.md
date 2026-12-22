# SEO audit: AI Tools Directory

Date: 18 December 2026. Site checked: the local copy at `http://localhost:3000` (production build), because the site is not online yet.

## The short answer

The site was already in good shape for search engines: every page loads, every tool page has its own title, description and canonical address, filters do not create duplicate pages, and there is a full sitemap (3,257 addresses).

The audit found 10 problems that could be fixed in the code, and all 10 are fixed. The biggest one: **the layout jumped while pages loaded**. Google measures this jumping (called "layout shift") and it was 4–8 times over Google's "poor" limit on most pages. It is now close to zero everywhere.

What is left needs the site to be online: Google Search Console, speed data from real visitors, and links from other sites.

## What was checked, and what could not be

| Checked | How |
|---|---|
| 150 pages crawled (home, 93 tool pages, 28 category pages, 16 blog pages, 11 repo pages, GITEX) | Claude SEO crawler, robots.txt respected |
| Titles, descriptions, headings, canonical addresses, share tags, structured data | Every crawled page, and by hand on each page type |
| robots.txt, sitemap, 404 pages, security headers | Direct requests |
| Loading speed and layout shift | Real browser (Edge) at phone (390px) and desktop (1440px) size, on pages that were not yet cached |

| Not possible yet | Why |
|---|---|
| Google rankings, clicks, which pages Google has indexed | Needs Google Search Console, which needs the site online |
| Speed for real visitors (Google's CrUX data) | Needs real traffic |
| Links from other websites, competitors' positions | The site is not online, so nothing links to it yet |
| Keyword search volumes | Needs a paid keyword tool; none was used |

The crawl stopped at 150 of 3,257 pages on purpose. The pages not crawled are tool and repo pages built from the same code as the ones checked.

## Before and after (150 crawled pages)

| Check | Before | After |
|---|---|---|
| Pages without a canonical address | 1 (home) | 0 |
| Pages with more than one H1 heading | 9 (blog list pages) | 0 |
| Titles over 60 characters (cut off in Google) | 103 | 1 (a tool whose name alone is 78 characters) |
| Descriptions under 70 characters (too short) | 70 | 0 |
| Descriptions over 160 characters | 2 | 0 |
| Pages with share tags (preview in WhatsApp, LinkedIn, X) | tool, repo and blog pages only | every page, with a picture |
| Breadcrumb data for Google | 7 pages | 106 pages |
| Layout shift, page not yet cached (phone) | 0.6–0.8 (poor is over 0.25) | 0–0.003 (good is under 0.1) |
| Time until the main content shows (phone) | under 1.8 s | under 1.7 s (good is under 2.5 s) |

## What was fixed

1. **Layout jumping while loading.** While a page waited for data, the footer sat right under a "Loading…" line, then jumped off the screen when the content arrived. The content area now always fills at least one screen, so the footer starts below it. On blog pages, the date line at the top (filled in by the browser) also pushed everything down on phones; it now has room reserved for it.
2. **Homepage.** It had a weak title ("AI Tools Directory") and no canonical address. New title: "AI Tools Directory: safety-checked AI tools, explained", a fuller description, and data that tells Google the site's name and publisher (`WebSite` and `Organization`).
3. **Share previews.** Home, tool lists, categories, repos, blog lists and GITEX had no preview tags, so a shared link showed no title or picture. They now have full tags and a new site picture. Every tool and repo also gets its own picture (name, tagline, category, price or stars) in the site's dark style.
4. **Titles cut off in Google.** The " · AI Tools Directory" ending made 103 titles too long. It is now added only when the title still fits in about 60 characters.
5. **Short descriptions.** 70 tool and repo pages used only their one-line tagline (36–69 characters). They now continue with the start of the tool's description, cut at a whole word (about 150 characters).
6. **Two H1 headings on blog list pages.** The loading placeholder had its own H1. It now uses plain text.
7. **Page 2, 3… of lists.** They pointed Google back to page 1, which can hide the tools listed there. Plain page 2 and later now point to themselves. Searches and filters still point to the plain list, so they don't compete with it.
8. **Tool pages.** Added breadcrumb data (All tools › Category › Tool). Freemium tools now also state their free plan as a $0 offer: only facts we have. No ratings or reviews were added, because we have none.
9. **Sitemap dates.** Home, tool lists and categories now carry the date of the newest listing, and the blog carries the date of its newest post. Previously they had no date.
10. **Small extras.** Basic security headers (`nosniff`, referrer policy, no framing by other sites, no camera, mic or location access), the "Powered by Next.js" header removed, and a `/llms.txt` page: a short, plain map of the site for AI assistants. Google does not use it.
11. **SEO fields on the 7 live blog posts** (with your OK). Auto SEO was run and saved on each one: a focus keyword, an SEO title of 28–38 characters (all 60 or under with the site name), a meta description of 115–153 characters, tags, and links to our own tool and category pages. Web addresses were kept and the posts stayed live. Each post's revision history has the version before, so any of them can be restored.

## What is still open

| Item | Why it is open | What it needs |
|---|---|---|
| One very long tool name (78 characters) | The name itself is that long | Nothing; Google shortens it |
| A missing tool or repo address answers "200 OK" with a "do not index" tag instead of "404" | This version of Next.js sends the page status before it knows the tool is missing. Google respects the tag. | Nothing now. A true 404 would need an extra database check on every tool page, which would slow pages down |
| Tool pages cannot show star ratings in Google | Google needs ratings or reviews, and we have none | Real user reviews in the future; never invented ones |
| Canonical addresses, sitemap and share links say `localhost:3000` | That is the local address | **Set `SITE_URL` to the real domain when the site goes live.** Without it, Google would be sent to localhost. |

## Ready for launch day

1. Set `SITE_URL` (for example `https://yourdomain.com`) on the website host.
2. Add the site to Google Search Console and submit `https://yourdomain.com/sitemap.xml`.
3. Check one tool page, one blog post and the homepage in Google's Rich Results Test.
4. About 30 days later, run the audit again on the live site (`/seo audit https://yourdomain.com`) to get Search Console, real speed and backlink data.
