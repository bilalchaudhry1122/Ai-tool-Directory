import Link from "next/link";
import { postPath } from "@/components/blog-card";
import { ArrowRightIcon } from "@/components/icons";
import { mixedStories } from "@/components/news";
import { TimeAgo } from "@/components/time-ago";
import { getPosts } from "@/lib/api";
import { topicStyle } from "@/lib/categories";

/**
 * Narrow side column for the tools list: the latest news stories (one per roundup in turn)
 * and the newest guides. Renders nothing when there is neither.
 */
export async function NewsColumn() {
  const [news, guides] = await Promise.all([
    getPosts({ kind: "news", limit: 5 }),
    getPosts({ kind: "guide", limit: 3 }),
  ]);
  const stories = mixedStories(news.items, 5);
  if (!stories.length && !guides.items.length) return null;

  return (
    <div className="grid gap-4">
      {stories.length ? (
        <section aria-labelledby="side-news" className="card p-5">
          <h2 id="side-news" className="font-display flex items-center gap-2 text-base font-semibold tracking-tight">
            <span className="h-2 w-2 rounded-full bg-signal" aria-hidden />
            Latest AI news
          </h2>
          <ol className="mt-2 divide-y divide-border">
            {stories.map(({ post, story }) => (
              <li key={`${post.slug}-${story.n}`} style={topicStyle(post.keyword)} className="py-3">
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                  <span className="cat-text font-semibold">{post.keyword}</span>
                  <span aria-hidden>·</span>
                  <TimeAgo iso={post.published_at} />
                </p>
                <Link
                  href={`${postPath(post)}#point-${story.n}`}
                  className="mt-0.5 block text-sm font-semibold leading-snug text-foreground hover:text-(--cat)"
                >
                  {story.heading}
                </Link>
              </li>
            ))}
          </ol>
          <Link href="/blog" className="mt-1 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-signal hover:text-signal-hover">
            More on the blog <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </section>
      ) : null}

      {guides.items.length ? (
        <section aria-labelledby="side-guides" className="card p-5">
          <h2 id="side-guides" className="font-display text-base font-semibold tracking-tight">Guides</h2>
          <p className="mt-0.5 text-xs text-muted">Guides that compare tools by use case and price.</p>
          <ul className="mt-2 divide-y divide-border">
            {guides.items.map((g) => (
              <li key={g.slug} style={topicStyle(g.keyword)} className="py-3">
                <Link href={postPath(g)} className="group flex gap-2.5">
                  <span className="cat-dot mt-1.5 h-2 w-2 shrink-0 rounded-full" aria-hidden />
                  <span>
                    <span className="block text-sm font-semibold leading-snug text-foreground group-hover:text-(--cat)">
                      {g.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {g.tool_count ?? 0} tools compared · {g.reading_minutes} min read
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/blog?type=guides" className="mt-1 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-signal hover:text-signal-hover">
            All guides <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </section>
      ) : null}
    </div>
  );
}
