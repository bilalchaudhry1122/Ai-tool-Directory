import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { coverLabel } from "@/components/blog-card";
import { PostVisual } from "@/components/post-cover";
import { TimeAgo, Today } from "@/components/time-ago";
import { topicStyle } from "@/lib/categories";
import { fmtDay } from "@/lib/format";
import type { BlogCard, BlogStory } from "@/lib/types";

/* The blog front page (/blog): news roundups and guides together. Masthead, section bar,
   lead story, latest stories, sections, outlets and archive. Everything shown comes from the
   posts themselves: no view counts, no "trending" claims. */

export function newsHref(keyword = "", page = 1, guides = false, tag = "") {
  const p = new URLSearchParams();
  if (guides) p.set("type", "guides");
  if (keyword) p.set("keyword", keyword);
  if (tag) p.set("tag", tag);
  if (page > 1) p.set("page", String(page));
  const q = p.toString();
  return q ? `/blog?${q}` : "/blog";
}

const postHref = (p: BlogCard, n?: number) => `/blog/${p.slug}${n ? `#point-${n}` : ""}`;
const headlinesOf = (p: BlogCard) => p.stories?.map((s) => s.heading) ?? p.headlines ?? [];

/** Dark masthead: today's date, the blog's name (or the section's), one line on what it is. */
export function Masthead({
  topic,
  guides = false,
  tag,
  placeholder = false,
}: {
  topic?: string;
  guides?: boolean;
  tag?: string;
  /** The loading copy: no <h1>, since the real masthead streams into the same HTML. */
  placeholder?: boolean;
}) {
  const H = placeholder ? "p" : "h1";
  return (
    <section className="ink-grid text-ink-text" style={topic ? topicStyle(topic) : undefined}>
      <div className="page-pad mx-auto max-w-7xl pb-8 pt-7 md:pb-10">
        {/* Room for two rows: the date is filled in by the browser and wraps the line on phones. */}
        <p className="flex min-h-12 flex-wrap sm:min-h-0 items-center justify-between gap-x-6 gap-y-1 border-b border-ink-line pb-3 text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
          <Today />
          <span>Every story linked to its source</span>
        </p>
        {tag ? (
          <>
            <p className="mt-6 text-sm text-ink-muted">
              <Link href="/blog" className="hover:text-white">Blog</Link>
              <span aria-hidden> / </span>Tag
            </p>
            <H className="font-display mt-2 break-words text-[clamp(2rem,4.6vw,3.5rem)] font-bold leading-none tracking-tight text-white">
              #{tag}
            </H>
            <p className="mt-3 max-w-2xl text-ink-muted">Every post tagged “{tag}”, newest first.</p>
          </>
        ) : topic ? (
          <>
            <p className="mt-6 text-sm text-ink-muted">
              <Link href="/blog" className="hover:text-white">Blog</Link>
              <span aria-hidden> / </span>Section
            </p>
            <H className="font-display mt-2 flex items-center gap-3 text-[clamp(2rem,4.6vw,3.5rem)] font-bold leading-none tracking-tight text-white">
              <span className="cat-dot-light h-3 w-3 shrink-0 rounded-full" aria-hidden />
              {topic}
            </H>
            <p className="mt-3 max-w-2xl text-ink-muted">Every news roundup and guide about {topic}, newest first.</p>
          </>
        ) : guides ? (
          <>
            <p className="mt-6 text-sm text-ink-muted">
              <Link href="/blog" className="hover:text-white">Blog</Link>
              <span aria-hidden> / </span>Section
            </p>
            <H className="font-display mt-2 text-[clamp(2rem,4.6vw,3.5rem)] font-bold leading-none tracking-tight text-white">
              Guides
            </H>
            <p className="mt-3 max-w-2xl text-ink-muted">
              Plain-language guides that compare tools from our directory by use case and price.
            </p>
          </>
        ) : (
          <>
            <H className="font-display mt-6 text-[clamp(2.2rem,5.4vw,4.25rem)] font-bold leading-none tracking-tight text-white">
              AI news &amp; guides
            </H>
            <p className="mt-3 max-w-2xl text-ink-muted">
              What changed in AI, by topic, written from the original reporting. Plus guides to choosing tools.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

/** Newspaper-style section bar under the masthead; scrolls sideways on phones. */
export function SectionNav({ keywords, active, guides = false }: { keywords: string[]; active: string; guides?: boolean }) {
  const items = ["", ...keywords];
  const tab = (on: boolean) =>
    `flex min-h-12 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors duration-200 ${
      on ? "border-[var(--cat,var(--signal))] text-white" : "border-transparent text-ink-muted hover:text-white"
    }`;
  return (
    <nav aria-label="Blog sections" className="border-y border-ink-line bg-ink text-ink-text">
      <div className="page-pad mx-auto max-w-7xl">
        <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {items.map((k) => {
            const on = !guides && k.toLowerCase() === active.toLowerCase();
            return [
              <li key={k || "front"} className="shrink-0">
                <Link
                  href={newsHref(k)}
                  aria-current={on ? "page" : undefined}
                  style={k ? topicStyle(k) : undefined}
                  className={tab(on)}
                >
                  {k ? <span className="cat-dot-light h-1.5 w-1.5 rounded-full" aria-hidden /> : null}
                  {k || "Front page"}
                </Link>
              </li>,
              // "Guides" sits right after "Front page"
              k === "" ? (
                <li key="guides" className="shrink-0 border-r border-ink-line pr-1">
                  <Link href={newsHref("", 1, true)} aria-current={guides ? "page" : undefined} className={tab(guides)}>
                    Guides
                  </Link>
                </li>
              ) : null,
            ];
          })}
        </ul>
      </div>
    </nav>
  );
}

/** Same height as SectionNav, shown while posts load, so nothing jumps. */
export function SectionNavPlaceholder() {
  return <div aria-hidden className="min-h-12 border-y border-ink-line bg-ink" />;
}

function Kicker({ keyword, guide = false }: { keyword: string; guide?: boolean }) {
  return (
    <span className="cat-text text-xs font-semibold uppercase tracking-[0.12em]">
      {guide ? <span className="text-foreground">Guide · </span> : null}
      {keyword}
    </span>
  );
}

const isGuide = (p: BlogCard) => p.kind === "guide";

function Dot() {
  return <span aria-hidden>·</span>;
}

/** The top story: wide cover, big headline, summary, time and sources. */
export function LeadStory({ post }: { post: BlogCard }) {
  return (
    <article style={topicStyle(post.keyword)} className="group relative">
      <div className="transition-transform duration-300 ease-out motion-safe:group-hover:-translate-y-1">
        <PostVisual image={post.image} priority keyword={post.keyword} date={post.published_at} headlines={headlinesOf(post)} variant="wide" label={coverLabel(post)} />
      </div>
      <p className="mt-5">
        <Kicker keyword={post.keyword} guide={isGuide(post)} />
      </p>
      <h2 className="font-display mt-2 text-[clamp(1.75rem,3.2vw,2.6rem)] font-bold leading-[1.08] tracking-tight text-balance">
        {/* the whole story is clickable through this link's ::after */}
        <Link href={postHref(post)} className="after:absolute after:inset-0 after:content-[''] group-hover:text-(--cat)">
          {post.title}
        </Link>
      </h2>
      {post.summary ? <p className="mt-3 max-w-3xl text-lg leading-relaxed text-muted">{post.summary}</p> : null}
      <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
        <TimeAgo iso={post.published_at} />
        <Dot />
        <span>{post.reading_minutes} min read</span>
        <Dot />
        <span>
          {isGuide(post)
            ? `${post.tool_count ?? 0} tools compared`
            : `${post.stories?.length ?? post.headlines?.length ?? 0} stories from ${post.source_count} ${
                post.source_count === 1 ? "source" : "sources"
              }`}
        </span>
      </p>
    </article>
  );
}

/** A second-tier top story: cover, topic, headline, one-line summary. */
export function TopStory({ post }: { post: BlogCard }) {
  return (
    <article style={topicStyle(post.keyword)} className="group relative">
      <div className="overflow-hidden rounded-xl transition-transform duration-300 ease-out motion-safe:group-hover:-translate-y-1">
        <PostVisual image={post.image} keyword={post.keyword} date={post.published_at} headlines={headlinesOf(post)} label={coverLabel(post)} />
      </div>
      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <Kicker keyword={post.keyword} guide={isGuide(post)} />
        <Dot />
        <TimeAgo iso={post.published_at} />
      </p>
      <h3 className="font-display mt-1.5 text-xl font-semibold leading-snug tracking-tight text-balance">
        <Link href={postHref(post)} className="after:absolute after:inset-0 after:content-[''] group-hover:text-(--cat)">
          {post.title}
        </Link>
      </h3>
      {post.summary ? <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{post.summary}</p> : null}
    </article>
  );
}

type Wire = { post: BlogCard; story: BlogStory };

/** Every news point across recent posts, newest post first: the "wire" next to the lead. */
export function latestStories(posts: BlogCard[], max = 8): Wire[] {
  return posts.filter((p) => !isGuide(p)).flatMap((post) => (post.stories ?? []).map((story) => ({ post, story }))).slice(0, max);
}

/** Like `latestStories`, but takes one story from each roundup in turn (newest first), for variety. */
export function mixedStories(all: BlogCard[], max = 5): Wire[] {
  const posts = all.filter((p) => !isGuide(p));
  const out: Wire[] = [];
  const longest = Math.max(0, ...posts.map((p) => p.stories?.length ?? 0));
  for (let i = 0; i < longest && out.length < max; i++) {
    for (const post of posts) {
      const story = post.stories?.[i];
      if (story && out.length < max) out.push({ post, story });
    }
  }
  return out;
}

export function LatestRail({ items, title = "Latest stories" }: { items: Wire[]; title?: string }) {
  return (
    <section aria-labelledby="latest" className="lg:border-l lg:border-border lg:pl-8">
      <h2 id="latest" className="font-display flex items-center gap-2.5 text-lg font-semibold tracking-tight">
        <span className="h-2 w-2 rounded-full bg-signal" aria-hidden />
        {title}
      </h2>
      <ol className="mt-2 divide-y divide-border">
        {items.map(({ post, story }) => (
          <li key={`${post.slug}-${story.n}`} style={topicStyle(post.keyword)} className="py-3.5">
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
              <Kicker keyword={post.keyword} />
              <Dot />
              <TimeAgo iso={post.published_at} />
            </p>
            <Link
              href={postHref(post, story.n)}
              className="mt-1 block font-semibold leading-snug text-foreground transition-colors duration-200 hover:text-(--cat)"
            >
              {story.heading}
            </Link>
            {story.site ? <p className="mt-1 text-xs text-muted">via {story.site}</p> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Section heading with a rule running to the edge, like a newspaper page. */
export function RuleHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="font-display flex items-center gap-4 text-2xl font-semibold tracking-tight">
      {children}
      <span className="h-px flex-1 bg-border" aria-hidden />
    </h2>
  );
}

/** One block per topic: its newest roundup with its stories, then older titles. */
export function TopicSections({ keywords, posts }: { keywords: string[]; posts: BlogCard[] }) {
  const groups = keywords
    .map((k) => [k, posts.filter((p) => p.keyword.toLowerCase() === k.toLowerCase())] as const)
    .filter(([, ps]) => ps.length > 0);
  if (groups.length < 2) return null;
  return (
    <section aria-labelledby="sections" className="mt-16">
      <RuleHeading id="sections">Sections</RuleHeading>
      <div className="mt-6 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
        {groups.map(([kw, ps]) => {
          const [first, ...rest] = ps;
          return (
            <section key={kw} style={topicStyle(kw)} aria-label={kw} className="border-t-4 border-(--cat) pt-4">
              <h3>
                <Link
                  href={newsHref(kw)}
                  className="font-display inline-flex min-h-11 items-center gap-2 text-xl font-semibold tracking-tight hover:text-(--cat)"
                >
                  {kw}
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
              </h3>
              <Link href={postHref(first)} className="group mt-1 block">
                <span className="block text-lg font-semibold leading-snug text-balance group-hover:text-(--cat)">
                  {first.title}
                </span>
                {first.summary ? (
                  <span className="mt-1.5 line-clamp-2 block text-sm leading-relaxed text-muted">{first.summary}</span>
                ) : null}
              </Link>
              <p className="mt-2 text-xs text-muted">
                <TimeAgo iso={first.published_at} />
              </p>
              <ul className="mt-3 space-y-1 border-t border-border pt-2">
                {(first.stories ?? []).slice(0, 3).map((s) => (
                  <li key={s.n}>
                    <Link
                      href={postHref(first, s.n)}
                      className="flex min-h-9 items-start gap-2.5 py-1 text-sm leading-snug text-foreground hover:text-(--cat)"
                    >
                      <span className="cat-dot mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full" aria-hidden />
                      {s.heading}
                    </Link>
                  </li>
                ))}
                {rest.slice(0, 2).map((p) => (
                  <li key={p.slug}>
                    <Link href={postHref(p)} className="flex min-h-9 items-start gap-2.5 py-1 text-sm font-medium leading-snug hover:text-(--cat)">
                      <ArrowRightIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                      {p.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

/** The outlets the roundups draw on (how many roundups cite each). */
export function Outlets({ posts }: { posts: BlogCard[] }) {
  const counts = new Map<string, number>();
  for (const p of posts) for (const s of p.sites ?? []) counts.set(s, (counts.get(s) ?? 0) + 1);
  const sites = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (sites.length < 3) return null;
  return (
    <section aria-labelledby="outlets" className="mt-16 rounded-2xl border border-border bg-surface p-6 md:p-8">
      <h2 id="outlets" className="font-display text-lg font-semibold tracking-tight">
        Reporting from {sites.length} outlets
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        The news sites these roundups are based on. We read the original articles and link every story to its
        source, so you can check it.
      </p>
      <ul className="mt-5 flex flex-wrap gap-2">
        {sites.map(([site, n]) => (
          <li key={site} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm">
            {site}
            {n > 1 ? <span className="text-xs tabular-nums text-muted">×{n}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Dense list of roundups: date, topic, headline, reading time. */
export function Archive({ posts }: { posts: BlogCard[] }) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {posts.map((p) => (
        <li key={p.slug} style={topicStyle(p.keyword)}>
          <Link
            href={postHref(p)}
            className="group grid gap-1 py-4 sm:grid-cols-[7rem_11rem_minmax(0,1fr)_auto] sm:items-baseline sm:gap-6"
          >
            <span className="text-sm tabular-nums text-muted">{fmtDay(p.published_at)}</span>
            <span className="cat-text truncate text-sm font-semibold">
              {isGuide(p) ? <span className="text-foreground">Guide · </span> : null}
              {p.keyword}
            </span>
            <span className="font-semibold leading-snug text-foreground group-hover:text-(--cat)">{p.title}</span>
            <span className="text-sm text-muted">{p.reading_minutes} min read</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
