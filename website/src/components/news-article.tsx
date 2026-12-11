import Link from "next/link";
import { BlogList, TopicChip } from "@/components/blog-card";
import { PostVisual } from "@/components/post-cover";
import { EditedNote, PostTags } from "@/components/post-tags";
import { RichText } from "@/components/rich-text";
import { ArrowLeftIcon, ExternalIcon } from "@/components/icons";
import { ShareButton } from "@/components/share-button";
import { ToolGrid } from "@/components/tool-card";
import { authorOf, postJsonLd } from "@/lib/post-schema";
import { topicStyle } from "@/lib/categories";
import { fmtDay } from "@/lib/format";
import type { BlogPost, BlogSource } from "@/lib/types";

function jsonLd(p: BlogPost) {
  return postJsonLd(p, { citation: p.sources.map((s) => s.url) });
}

/** Small link chips to the original reporting a point is based on. */
function Cites({ ids, sources }: { ids: number[]; sources: Map<number, BlogSource> }) {
  const list = ids.map((n) => sources.get(n)).filter((s): s is BlogSource => Boolean(s));
  if (list.length === 0) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>Source{list.length > 1 ? "s" : ""}:</span>
      {list.map((s) => (
        <a
          key={s.n}
          href={s.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors duration-200 hover:border-(--cat) hover:text-(--cat)"
        >
          {s.site}
          <ExternalIcon className="h-3 w-3" />
          <span className="sr-only"> ({s.title}, opens in a new tab)</span>
        </a>
      ))}
    </p>
  );
}

const num = (i: number) => String(i + 1).padStart(2, "0");

/** A news roundup: numbered points that each link to their sources. */
export function NewsArticle({ post }: { post: BlogPost }) {
  const sources = new Map(post.sources.map((s) => [s.n, s]));
  const c = post.content;
  const contents = [
    ...c.points.map((pt, i) => ({ id: `point-${i + 1}`, label: pt.heading, n: num(i) })),
    ...(c.takeaway ? [{ id: "takeaway", label: "What it means for you", n: "" }] : []),
    ...(c.faq.length ? [{ id: "faq", label: "Questions and answers", n: "" }] : []),
    { id: "sources", label: "Sources", n: "" },
  ];

  return (
    <div style={topicStyle(post.keyword)}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(post) }} />
      <div className="read-progress" aria-hidden />

      {/* Dark top: topic, headline, the short version, byline */}
      <header className="ink-grid border-b border-ink-line text-ink-text">
        <div className="page-pad mx-auto max-w-[66rem] pb-24 pt-10 md:pb-36 md:pt-14">
          <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            <Link href="/blog" className="inline-flex items-center gap-1.5 hover:text-white">
              <ArrowLeftIcon /> Blog
            </Link>
            <span aria-hidden>/</span>
            <Link href={`/blog?keyword=${encodeURIComponent(post.keyword)}`} className="hover:text-white">
              {post.keyword}
            </Link>
          </nav>
          <TopicChip keyword={post.keyword} tone="dark" />
          <h1 className="font-display mt-4 max-w-4xl text-[clamp(2rem,4.2vw,3.25rem)] font-bold leading-[1.08] tracking-tight text-white text-balance">
            {post.title}
          </h1>
          {post.summary ? (
            <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink-muted md:text-xl">{post.summary}</p>
          ) : null}
          <p className="mt-6 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-muted">
            <span className="font-medium text-ink-text">{authorOf(post)}</span>
            <span aria-hidden>·</span>
            <time dateTime={post.published_at ?? undefined}>{fmtDay(post.published_at)}</time>
            <span aria-hidden>·</span>
            <span>{post.reading_minutes} min read</span>
            <span aria-hidden>·</span>
            <span>
              {post.sources.length} {post.sources.length === 1 ? "source" : "sources"}
            </span>
          </p>
        </div>
      </header>

      <div className="page-pad mx-auto max-w-[66rem] pb-10">
        <div className="relative -mt-16 mb-10 rounded-2xl shadow-[0_24px_48px_-28px_rgb(11_17_23/0.55)] md:-mt-28">
          <PostVisual
            image={post.image}
            priority
            keyword={post.keyword}
            date={post.published_at}
            headlines={c.points.map((pt) => pt.heading)}
            variant="hero"
          />
        </div>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-10">
          <article className="card min-w-0 p-6 md:p-10">
            <RichText media={post.media} base={1} text={c.intro} className="text-lg leading-relaxed text-foreground md:text-[1.1875rem]" />

            <div className="text-[1.0625rem] leading-relaxed">
              {c.points.map((pt, i) => (
                <section key={i} id={`point-${i + 1}`} className="mt-10 scroll-mt-24 border-t border-border pt-8">
                  <p className="cat-text font-figures text-sm font-bold">{num(i)}</p>
                  <h2 className="font-display mt-1 text-xl font-semibold leading-snug tracking-tight md:text-[1.375rem]">
                    {pt.heading}
                  </h2>
                  <RichText media={post.media} text={pt.body} className="mt-3 text-foreground/90" />
                  <Cites ids={pt.sources ?? []} sources={sources} />
                </section>
              ))}

              {c.takeaway ? (
                <section
                  id="takeaway"
                  className="mt-10 scroll-mt-24 rounded-xl border-l-4 border-(--cat) bg-[color-mix(in_srgb,var(--cat)_7%,white)] p-5 md:p-6"
                >
                  <h2 className="font-display text-lg font-semibold">What it means for you</h2>
                  <RichText media={post.media} text={c.takeaway} className="mt-2 text-foreground/90" />
                </section>
              ) : null}

              {c.faq.length ? (
                <section id="faq" className="mt-10 scroll-mt-24">
                  <h2 className="font-display text-xl font-semibold tracking-tight">Questions and answers</h2>
                  <div className="mt-3 divide-y divide-border border-y border-border">
                    {c.faq.map((q) => (
                      <details key={q.question} className="group py-1">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-medium marker:hidden">
                          <h3 className="text-base font-semibold leading-snug">{q.question}</h3>
                          <span
                            aria-hidden
                            className="cat-text text-lg leading-none transition-transform duration-200 group-open:rotate-45"
                          >
                            +
                          </span>
                        </summary>
                        <div className="pb-3"><RichText media={post.media} base={3} text={q.answer} className="text-muted" /></div>
                      </details>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="mt-10 scroll-mt-24" id="sources" aria-labelledby="sources-h">
                <h2 id="sources-h" className="font-display text-xl font-semibold tracking-tight">Sources</h2>
                <ol className="mt-3 grid gap-3 text-sm">
                  {post.sources.map((s) => (
                    <li key={s.n} className="flex gap-3">
                      <span className="cat-text font-figures w-5 shrink-0 text-right font-semibold">{s.n}</span>
                      <span className="min-w-0">
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="font-medium text-foreground underline-offset-2 hover:text-signal hover:underline"
                        >
                          {s.title}
                          <ExternalIcon className="ml-1 inline h-3.5 w-3.5 align-[-2px]" />
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                        <span className="block text-muted">
                          {s.site} · {fmtDay(s.published_at)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
            <PostTags tags={post.tags} />
          </article>

          <aside className="grid content-start gap-4 lg:sticky lg:top-24 lg:self-start">
            <nav aria-labelledby="toc" className="card hidden p-5 lg:block">
              <p id="toc" className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                In this roundup
              </p>
              <ol className="mt-3 grid gap-1 text-sm">
                {contents.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="flex gap-2.5 rounded-lg px-2 py-1.5 leading-snug text-foreground transition-colors duration-200 hover:bg-background hover:text-(--cat)"
                    >
                      <span className="cat-text font-figures w-5 shrink-0 font-semibold">{item.n}</span>
                      <span>{item.label}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <div className="card p-5 text-sm">
              <p className="font-medium">How this post was made</p>
              <p className="mt-2 leading-relaxed text-muted">
                Written with AI from {post.sources.length} news {post.sources.length === 1 ? "source" : "sources"},
                then checked automatically: every point links to its source and the wording is our own. Nothing here
                is sponsored.
              </p>
              <EditedNote post={post} />
              <div className="mt-4">
                <ShareButton title={post.title} />
              </div>
            </div>
          </aside>
        </div>

        {post.tools.length ? (
          <section className="mt-14" aria-labelledby="tools">
            <h2 id="tools" className="font-display text-2xl font-semibold tracking-tight">Tools to try</h2>
            <p className="mb-4 mt-1 text-muted">Listed in our directory and related to this topic.</p>
            <ToolGrid tools={post.tools} cols="sm:grid-cols-2 lg:grid-cols-3" empty={null} />
          </section>
        ) : null}

        {post.more.length ? (
          <section className="mt-14" aria-labelledby="more">
            <h2 id="more" className="font-display mb-4 text-2xl font-semibold tracking-tight">More from the blog</h2>
            <BlogList posts={post.more} cols="md:grid-cols-2 lg:grid-cols-3" />
          </section>
        ) : null}
      </div>
    </div>
  );
}
