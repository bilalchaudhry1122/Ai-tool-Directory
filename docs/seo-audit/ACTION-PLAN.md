# SEO action plan

Based on the audit of 18 December 2026 (see `FULL-AUDIT-REPORT.md`). Everything that could be done in the code is done. What is left:

## Done after the audit

- Auto SEO saved on the 7 live blog posts (owner approved, 18 December): every title is 60 characters or fewer, and every description is 160 or fewer.

## Launch day

| # | Action | Who | Effort | How to check it worked |
|---|---|---|---|---|
| 2 | Set `SITE_URL` to the real domain on the website host | Whoever deploys | 2 minutes | View the page source of any tool: the `canonical` link starts with the real domain |
| 3 | Add the site to Google Search Console and submit the sitemap | Owner (needs a Google account) | 15 minutes | Search Console › Sitemaps shows "Success" and about 3,000 addresses found |
| 4 | Test the homepage, a tool page and a blog post in Google's Rich Results Test | Anyone | 10 minutes | Breadcrumbs and Article are found, with no errors |
| 5 | Share a tool link in WhatsApp or LinkedIn | Anyone | 2 minutes | The preview shows the tool's name and picture |

## First month after launch

| # | Action | Why | How to check it worked |
|---|---|---|---|
| 6 | Watch Search Console › Pages | Shows which pages Google indexed and why some were left out | Indexed pages rise week by week |
| 7 | Watch Search Console › Core Web Vitals | Real-visitor speed and layout shift | All addresses "Good" |
| 8 | Run `/seo audit https://yourdomain.com` again after 30 days | Adds Google data, real speed and backlinks, which were not possible locally | A new report in `docs/seo-audit/` |

## Later (growth, not fixes)

- Short intro text on each category page (what to look for, typical prices), written from our own listings. This gives category pages more to rank for than a list of tools.
- Get the site listed where AI tool makers look (Product Hunt, AI newsletters, GitHub "awesome" lists). Links from other sites are the biggest remaining ranking factor, and the site has none yet.
- Collect real user reviews. Only then can Google show stars on tool pages.
