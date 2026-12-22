import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { PostVisual } from "@/components/post-cover";
import { topicStyle } from "@/lib/categories";
import { fmtDay } from "@/lib/format";
import type { BlogCard } from "@/lib/types";

/** Every post, news roundup or guide, lives on the blog. */
export const postPath = (p: Pick<BlogCard, "slug">) => `/blog/${p.slug}`;

export const coverLabel = (p: Pick<BlogCard, "kind">) => (p.kind === "guide" ? "Guide" : "AI news, explained");

/** The topic as a soft chip in the topic's colour (see `topicStyle`). */
export function TopicChip({ keyword, tone = "light" }: { keyword: string; tone?: "light" | "dark" }) {
  return (
    <span
      style={topicStyle(keyword)}
      className={`inline-flex items-center gap-1.5 self-start whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
        tone === "dark" ? "border border-ink-line bg-ink-raised text-ink-text" : "cat-chip"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone === "dark" ? "cat-dot-light" : "cat-dot"}`} aria-hidden />
      {keyword}
    </span>
  );
}

function Meta({ post }: { post: BlogCard }) {
  const guide = post.kind === "guide";
  const n = guide ? (post.tool_count ?? 0) : post.source_count;
  return (
    <>
      <time dateTime={post.published_at ?? undefined} className="tabular-nums">
        {fmtDay(post.published_at)}
      </time>
      <span aria-hidden>·</span>
      <span>{post.reading_minutes} min read</span>
      <span aria-hidden>·</span>
      <span>
        {n} {guide ? (n === 1 ? "tool" : "tools") : n === 1 ? "source" : "sources"}
      </span>
    </>
  );
}

/** One post in a list: cover on top, then date, headline, summary and (news) the sites it draws on. */
export function BlogPostCard({ post }: { post: BlogCard }) {
  return (
    <Link href={postPath(post)} style={topicStyle(post.keyword)} className="card lift group flex h-full flex-col overflow-hidden">
      <PostVisual image={post.image} keyword={post.keyword} date={post.published_at} headlines={post.headlines} label={coverLabel(post)} />
      <div className="flex flex-1 flex-col p-5">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="cat-text font-semibold">{post.keyword}</span>
          <span aria-hidden>·</span>
          <Meta post={post} />
        </p>
        <h3 className="font-display mt-2 text-lg font-semibold leading-snug tracking-tight text-foreground text-balance group-hover:text-(--cat)">
          {post.title}
        </h3>
        {post.summary ? (
          <p className="mt-2 line-clamp-2 flex-1 text-sm leading-relaxed text-muted">{post.summary}</p>
        ) : (
          <span className="flex-1" />
        )}
        {post.kind !== "guide" && post.sites?.length ? (
          <p className="mt-4 truncate border-t border-border pt-3 text-xs text-muted">
            <span className="font-medium text-foreground">From</span> {post.sites.join(" · ")}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

/** The newest post as the lead: big cover on the left, headline and summary on the right. */
export function FeaturedPost({ post }: { post: BlogCard }) {
  const guide = post.kind === "guide";
  return (
    <article style={topicStyle(post.keyword)} className="group relative grid items-center gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
      <div className="transition-transform duration-300 ease-out motion-safe:group-hover:-translate-y-1">
        <PostVisual image={post.image} keyword={post.keyword} date={post.published_at} headlines={post.headlines} variant="lead" label={coverLabel(post)} />
      </div>
      <div className="flex flex-col">
        <p className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            {guide ? "Latest guide" : "Latest roundup"}
          </span>
          <TopicChip keyword={post.keyword} />
        </p>
        <h2 className="font-display mt-4 text-[clamp(1.75rem,3vw,2.75rem)] font-bold leading-[1.08] tracking-tight text-balance">
          {/* the whole block is clickable through this link's ::after */}
          <Link href={postPath(post)} className="after:absolute after:inset-0 after:content-[''] group-hover:text-(--cat)">
            {post.title}
          </Link>
        </h2>
        {post.summary ? <p className="mt-4 text-lg leading-relaxed text-muted">{post.summary}</p> : null}
        <p className="mt-5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
          <Meta post={post} />
        </p>
        {!guide && post.sites?.length ? (
          <p className="mt-2 text-sm text-muted">
            <span className="font-medium text-foreground">From</span> {post.sites.join(" · ")}
          </p>
        ) : null}
        <span
          aria-hidden
          className="cat-fill mt-7 inline-flex min-h-11 items-center gap-2 self-start rounded-full px-5 text-sm font-semibold"
        >
          {guide ? "Read the guide" : "Read the roundup"}
          <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </span>
      </div>
    </article>
  );
}

/** The end of a post: one clear next story to read, big enough to be the obvious next step. */
export function UpNext({ post }: { post: BlogCard }) {
  const guide = post.kind === "guide";
  return (
    <section aria-labelledby="up-next" className="mt-14">
      <h2 id="up-next" className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Up next</h2>
      <Link
        href={postPath(post)}
        style={topicStyle(post.keyword)}
        className="card lift group mt-3 grid overflow-hidden sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
      >
        <PostVisual image={post.image} keyword={post.keyword} date={post.published_at} headlines={post.headlines} label={coverLabel(post)} />
        <div className="flex flex-col justify-center p-5 md:p-8">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="cat-text font-semibold">{guide ? "Guide" : "News"} · {post.keyword}</span>
            <span aria-hidden>·</span>
            <span>{post.reading_minutes} min read</span>
          </p>
          <p className="font-display mt-2 text-xl font-semibold leading-snug tracking-tight text-balance group-hover:text-(--cat) md:text-2xl">
            {post.title}
          </p>
          {post.summary ? <p className="mt-2 line-clamp-2 text-muted">{post.summary}</p> : null}
          <span className="cat-text mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">
            {guide ? "Read the guide" : "Read the roundup"}
            <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
    </section>
  );
}

export function BlogList({ posts, cols = "md:grid-cols-2 xl:grid-cols-3" }: { posts: BlogCard[]; cols?: string }) {
  return (
    <ul className={`grid grid-cols-1 gap-4 ${cols}`}>
      {posts.map((p) => (
        <li key={p.slug}>
          <BlogPostCard post={p} />
        </li>
      ))}
    </ul>
  );
}
