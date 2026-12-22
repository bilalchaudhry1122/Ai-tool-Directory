import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { LatestRail, mixedStories, TopStory } from "@/components/news";
import { SearchField } from "@/components/search-field";
import { ApiDown, ToolGrid } from "@/components/tool-card";
import { ToolLogo } from "@/components/tool-logo";
import { getCategorySamples, getPosts, getStats, getTools } from "@/lib/api";
import { CATEGORIES, catStyle, getCategory } from "@/lib/categories";
import { fmtDay, listingPath } from "@/lib/format";
import { SITE_URL } from "@/lib/api";
import { SITE_NAME } from "@/lib/post-schema";
import { ldJson, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "AI Tools Directory: safety-checked AI tools, explained",
  description:
    "Find the right AI tool for the job. Every listing is safety-checked and described in plain words from its own website, with pricing, features and alternatives.",
  path: "/",
});

/** Tells search engines the site's name and who publishes it (shown beside results). */
const SITE_LD = ldJson({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: SITE_NAME, url: `${SITE_URL}/`, inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` } },
    { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: SITE_NAME, url: `${SITE_URL}/` },
  ],
});

function SectionHead({ id, title, sub, href, link }: { id: string; title: string; sub?: string; href?: string; link?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id={id} className="font-display text-2xl font-semibold tracking-tight md:text-3xl">{title}</h2>
        {sub ? <p className="mt-1 text-muted">{sub}</p> : null}
      </div>
      {href ? (
        <Link href={href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-signal hover:text-signal-hover">
          {link} <ArrowRightIcon />
        </Link>
      ) : null}
    </div>
  );
}

export default async function Home() {
  // Tools and GitHub repos are separate sections; the tool parts below show tools only.
  const [stats, latest, free, samples, repos, news] = await Promise.all([
    getStats("tool"),
    getTools({ kind: "tool", sort: "new", limit: 12 }),
    getTools({ kind: "tool", sort: "new", limit: 6, price: "free,open-source" }),
    getCategorySamples("tool"),
    getTools({ kind: "repo", sort: "new", limit: 6 }),
    getPosts({ kind: "news", limit: 6 }),
  ]);
  // News: the two newest roundups as cards; beside them the newest stories, one per roundup in turn.
  const newsTops = news.items.slice(0, 2);
  const newsWire = mixedStories(news.items, 5);
  const popular = [...CATEGORIES]
    .filter((c) => c.slug !== "other")
    .sort((a, b) => (stats.categories[b.slug] ?? 0) - (stats.categories[a.slug] ?? 0))
    .slice(0, 5);
  const hub = [...CATEGORIES].sort(
    (a, b) => (stats.categories[b.slug] ?? 0) - (stats.categories[a.slug] ?? 0),
  );

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: SITE_LD }} />
      {/* Dark, search-first top */}
      <section className="ink-grid border-b border-ink-line text-ink-text">
        <div className="page-pad mx-auto grid max-w-7xl items-center gap-12 py-14 md:py-20 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-ink-line bg-ink-raised px-3 py-1 text-xs font-medium tracking-wide text-ink-text">
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal-bright opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-signal-bright" />
              </span>
              Updated every hour · {stats.tools.toLocaleString("en")} tools · {stats.repos.toLocaleString("en")} GitHub repos
            </p>
            <h1 className="animate-rise mt-5 text-balance font-display text-[clamp(2.4rem,5.2vw,4.4rem)] font-bold leading-[1.02] tracking-tight text-white">
              Find the right AI tool.{" "}
              <span className="text-signal-bright">Checked and explained.</span>
            </h1>
            <p className="animate-rise-delay mt-5 max-w-xl text-lg leading-relaxed text-ink-muted">
              AI tools from across the web, each safety-checked and described in plain words from its own website.
            </p>
            <SearchField tone="dark" className="animate-rise-delay-2 mt-7 max-w-xl" />
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-ink-muted">Popular:</span>
              {popular.map((c) => (
                <Link
                  key={c.slug}
                  href={`/categories/${c.slug}`}
                  style={catStyle(c.slug)}
                  className="inline-flex items-center gap-2 rounded-full border border-ink-line px-3 py-1 text-ink-text transition-colors duration-200 hover:border-signal-bright hover:text-white"
                >
                  <span className="cat-dot-light h-2 w-2 rounded-full" aria-hidden />
                  {c.name}
                </Link>
              ))}
            </div>
            <dl className="mt-10 grid max-w-xl grid-cols-2 gap-6 sm:grid-cols-4">
              {[
                [stats.tools.toLocaleString("en"), "AI tools"],
                [stats.repos.toLocaleString("en"), "GitHub repos"],
                [stats.free_to_try.toLocaleString("en"), "Free to try"],
                [stats.added_week.toLocaleString("en"), "Tools added this week"],
              ].map(([v, l]) => (
                <div key={l}>
                  <dt className="sr-only">{l}</dt>
                  <dd className="font-figures text-2xl font-semibold text-white md:text-3xl">{v}</dd>
                  <dd className="mt-0.5 text-sm text-ink-muted">{l}</dd>
                </div>
              ))}
            </dl>
          </div>

          <aside aria-labelledby="just-added" className="rounded-2xl border border-ink-line bg-ink-raised/90 p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="just-added" className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Newest tools
              </h2>
              <Link href="/tools" className="text-xs font-semibold text-signal-bright hover:underline">View all</Link>
            </div>
            {latest.items.length ? (
              <ul className="divide-y divide-ink-line">
                {latest.items.slice(0, 5).map((t) => (
                  <li key={t.slug}>
                    <Link href={listingPath(t)} className="group flex items-center gap-3 py-3">
                      <ToolLogo name={t.name} src={t.logo_url} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-white group-hover:text-signal-bright">{t.name}</span>
                        <span className="flex items-center gap-1.5 text-sm text-ink-muted" style={catStyle(t.category)}>
                          <span className="cat-dot-light h-2 w-2 shrink-0 rounded-full" aria-hidden />
                          <span className="truncate">{getCategory(t.category)?.name}</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                        {fmtDay(t.listed_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-sm text-ink-muted">The first listings are being prepared.</p>
            )}
          </aside>
        </div>
      </section>

      {/* Light body */}
      <section aria-labelledby="categories-h" id="categories" className="page-pad mx-auto max-w-7xl scroll-mt-20 py-14">
        <SectionHead id="categories-h" title="Browse by category" sub="Every tool sits in one main category." />
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {hub.map((c) => {
            const count = stats.categories[c.slug] ?? 0;
            const tools = samples[c.slug] ?? [];
            return (
              <li key={c.slug} style={catStyle(c.slug)} className="card relative flex flex-col overflow-hidden p-5">
                <span className="cat-dot absolute inset-x-0 top-0 h-1" aria-hidden />
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={`/categories/${c.slug}`} className="font-display text-lg font-semibold tracking-tight hover:text-(--cat)">
                    {c.name}
                  </Link>
                  <span className="cat-chip rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums">
                    {count.toLocaleString("en")}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">{c.blurb}</p>
                {tools.length ? (
                  <ul className="mt-4 grid gap-2">
                    {tools.map((t) => (
                      <li key={t.slug}>
                        <Link href={listingPath(t)} className="flex items-center gap-2.5 text-sm hover:text-(--cat)">
                          <ToolLogo name={t.name} src={t.logo_url} size="sm" />
                          <span className="truncate">{t.name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-muted">None listed yet. New tools are checked every hour.</p>
                )}
                <Link
                  href={`/categories/${c.slug}`}
                  className="cat-text group mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold hover:underline"
                >
                  See all {c.name.toLowerCase()} tools{" "}
                  <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="latest-h" className="page-pad mx-auto max-w-7xl py-14">
        <SectionHead
          id="latest-h"
          title="Newest tools"
          sub="Newest on top, by the date each tool was listed on the web."
          href="/tools"
          link="View all tools"
        />
        {latest.error ? (
          <ApiDown />
        ) : (
          <ToolGrid tools={latest.items} showNew={false} cols="sm:grid-cols-2 lg:grid-cols-3" empty="New tools appear here as soon as they pass our checks." />
        )}
      </section>

      {repos.items.length ? (
        <section aria-labelledby="repos-h" className="page-pad mx-auto max-w-7xl py-14">
          <SectionHead
            id="repos-h"
            title="Newest GitHub repos"
            sub="Open-source AI projects you can run yourself, newest on top."
            href="/repos"
            link={`See all ${stats.repos.toLocaleString("en")} repos`}
          />
          <ToolGrid tools={repos.items} showNew={false} cols="sm:grid-cols-2 lg:grid-cols-3" empty="" />
          <p className="mt-4 text-sm">
            <Link href="/repos?sort=stars" className="font-semibold text-signal hover:text-signal-hover">
              Most-starred repos
            </Link>
          </p>
        </section>
      ) : null}

      {free.items.length ? (
        <section aria-labelledby="free-h" className="page-pad mx-auto max-w-7xl py-14">
          <SectionHead
            id="free-h"
            title="Free and open source"
            sub="Tools you can use without paying."
            href="/tools?price=free,open-source"
            link="See all free tools"
          />
          <ToolGrid tools={free.items} showNew={false} cols="sm:grid-cols-2 lg:grid-cols-3" empty="" />
        </section>
      ) : null}

      {/* News sits after the tool lists so the page goes hero → categories (owner's request). */}
      {newsTops.length ? (
        <section aria-labelledby="news-h" className="page-pad mx-auto max-w-7xl py-14">
          <SectionHead
            id="news-h"
            title="Latest AI news"
            sub="What changed in AI, in short roundups with every story linked to its source."
            href="/blog"
            link="Read the blog"
          />
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="grid content-start gap-8 sm:grid-cols-2">
              {newsTops.map((p) => (
                <TopStory key={p.slug} post={p} />
              ))}
            </div>
            {newsWire.length ? <LatestRail items={newsWire} /> : null}
          </div>
        </section>
      ) : null}

      <section id="how" aria-labelledby="how-h" className="page-pad mx-auto max-w-7xl scroll-mt-20 pb-20 pt-14">
        <SectionHead id="how-h" title="How listings are made" />
        <ol className="grid gap-4 md:grid-cols-3">
          {[
            ["Found", "We watch launch feeds, GitHub and other AI directories for tools that are new to us. From other directories we take only the tool’s name and link."],
            ["Checked", "Each website is tested for a secure connection, a real product page, domain age and other safety signals, then given a trust score."],
            ["Described", "The description, features and pricing are written fresh from the tool’s own website. Nothing is sponsored."],
          ].map(([t, d], i) => (
            <li key={t} className="card p-6">
              <p className="font-figures text-sm font-semibold text-signal">0{i + 1}</p>
              <h3 className="font-display mt-1 text-lg font-semibold">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
