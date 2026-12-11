import Link from "next/link";
import { BlogList, TopicChip } from "@/components/blog-card";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/icons";
import { PostVisual } from "@/components/post-cover";
import { EditedNote, PostTags } from "@/components/post-tags";
import { RichText } from "@/components/rich-text";
import { PriceBadge } from "@/components/price-badge";
import { ShareButton } from "@/components/share-button";
import { ToolLogo } from "@/components/tool-logo";
import { SITE_URL } from "@/lib/api";
import { authorOf, postJsonLd } from "@/lib/post-schema";
import { topicStyle } from "@/lib/categories";
import { fmtDay, listingPath } from "@/lib/format";
import type { BlogPost, ToolCard } from "@/lib/types";

function jsonLd(p: BlogPost) {
  return postJsonLd(p, {
    mentions: p.tools.map((t) => ({ "@type": "SoftwareApplication", name: t.name, url: `${SITE_URL}${listingPath(t)}` })),
  });
}

/** A listed tool inside a section: logo, name, one line, price. Links to its checked listing. */
function ToolMention({ tool }: { tool: ToolCard }) {
  return (
    <Link
      href={listingPath(tool)}
      className="group flex min-w-0 items-center gap-3 rounded-xl border border-border bg-surface p-3 transition-colors duration-200 hover:border-(--cat)"
    >
      <ToolLogo name={tool.name} src={tool.logo_url} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate font-semibold text-foreground group-hover:text-(--cat)">{tool.name}</span>
          <PriceBadge price={tool.price_type} />
        </span>
        {tool.tagline ? <span className="mt-0.5 line-clamp-1 block text-sm text-muted">{tool.tagline}</span> : null}
      </span>
      <ArrowRightIcon className="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-(--cat)" />
    </Link>
  );
}

const num = (i: number) => String(i + 1).padStart(2, "0");

/** A guide: tools compared by use case, each linking to its listing. */
export function GuideArticle({ post }: { post: BlogPost }) {
  const c = post.content;
  const tools = new Map(post.tools.map((t) => [t.slug, t]));
  const contents = [
    { id: "at-a-glance", label: "At a glance", n: "" },
    ...c.points.map((pt, i) => ({ id: `point-${i + 1}`, label: pt.heading, n: num(i) })),
    ...(c.takeaway ? [{ id: "takeaway", label: "How to choose", n: "" }] : []),
    ...(c.faq.length ? [{ id: "faq", label: "Questions and answers", n: "" }] : []),
  ];

  return (
    <div style={topicStyle(post.keyword)}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(post) }} />
      <div className="read-progress" aria-hidden />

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
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink">Guide</span>
            <TopicChip keyword={post.keyword} tone="dark" />
          </div>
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
              {post.tools.length} {post.tools.length === 1 ? "tool" : "tools"} compared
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
            label="Guide"
          />
        </div>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-10">
          <article className="card min-w-0 p-6 md:p-10">
            <RichText media={post.media} base={1} text={c.intro} className="text-lg leading-relaxed text-foreground md:text-[1.1875rem]" />

            {post.tools.length ? (
              <section id="at-a-glance" aria-labelledby="glance-h" className="mt-8 scroll-mt-24">
                <h2 id="glance-h" className="font-display text-lg font-semibold">At a glance</h2>
                <div className="mt-3 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[30rem] text-left text-sm">
                    <thead className="bg-background text-xs uppercase tracking-[0.08em] text-muted">
                      <tr>
                        <th scope="col" className="px-4 py-2.5 font-semibold">Tool</th>
                        <th scope="col" className="px-4 py-2.5 font-semibold">What it is</th>
                        <th scope="col" className="px-4 py-2.5 font-semibold">Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {post.tools.map((t) => (
                        <tr key={t.slug}>
                          <th scope="row" className="px-4 py-3 font-semibold">
                            <Link href={listingPath(t)} className="hover:text-(--cat) hover:underline">{t.name}</Link>
                          </th>
                          <td className="px-4 py-3 text-muted">{t.tagline}</td>
                          <td className="px-4 py-3"><PriceBadge price={t.price_type} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}

            <div className="text-[1.0625rem] leading-relaxed">
              {c.points.map((pt, i) => {
                const mentioned = (pt.tools ?? []).map((s) => tools.get(s)).filter((t): t is ToolCard => Boolean(t));
                return (
                  <section key={i} id={`point-${i + 1}`} className="mt-10 scroll-mt-24 border-t border-border pt-8">
                    <p className="cat-text font-figures text-sm font-bold">{num(i)}</p>
                    <h2 className="font-display mt-1 text-xl font-semibold leading-snug tracking-tight md:text-[1.375rem]">
                      {pt.heading}
                    </h2>
                    <RichText media={post.media} text={pt.body} className="mt-3 text-foreground/90" />
                    {mentioned.length ? (
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        {mentioned.map((t) => (
                          <ToolMention key={t.slug} tool={t} />
                        ))}
                      </div>
                    ) : null}
                  </section>
                );
              })}

              {c.takeaway ? (
                <section
                  id="takeaway"
                  className="mt-10 scroll-mt-24 rounded-xl border-l-4 border-(--cat) bg-[color-mix(in_srgb,var(--cat)_7%,white)] p-5 md:p-6"
                >
                  <h2 className="font-display text-lg font-semibold">How to choose</h2>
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
                          <span aria-hidden className="cat-text text-lg leading-none transition-transform duration-200 group-open:rotate-45">
                            +
                          </span>
                        </summary>
                        <div className="pb-3"><RichText media={post.media} base={3} text={q.answer} className="text-muted" /></div>
                      </details>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
            <PostTags tags={post.tags} />
          </article>

          <aside className="grid content-start gap-4 lg:sticky lg:top-24 lg:self-start">
            <nav aria-labelledby="toc" className="card hidden p-5 lg:block">
              <p id="toc" className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">In this guide</p>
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
              <p className="font-medium">How this guide was made</p>
              <p className="mt-2 leading-relaxed text-muted">
                Written with AI from our own listings of {post.tools.length} tools, which were safety-checked and
                described from each tool&apos;s website. We did not test the tools. Prices change, so check each
                tool&apos;s site before you pay. Nothing here is sponsored.
              </p>
              <EditedNote post={post} />
              <div className="mt-4">
                <ShareButton title={post.title} />
              </div>
            </div>
          </aside>
        </div>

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
