import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  Archive,
  latestStories,
  LatestRail,
  LeadStory,
  Masthead,
  newsHref,
  Outlets,
  RuleHeading,
  SectionNav,
  SectionNavPlaceholder,
  TopicSections,
  TopStory,
} from "@/components/news";
import { ApiDown } from "@/components/tool-card";
import { getPosts } from "@/lib/api";
import { pagedPath, pageMeta } from "@/lib/seo";

const PER_PAGE = 24;

export async function generateMetadata({ searchParams }: PageProps<"/blog">): Promise<Metadata> {
  return pageMeta({
    title: "Blog: AI news & guides",
    description:
      "The latest AI news by topic, every story linked to its source, plus plain-language guides to choosing AI tools.",
    path: pagedPath("/blog", await searchParams),
  });
}

type Raw = { keyword?: string | string[]; page?: string | string[]; type?: string | string[]; tag?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function BlogPage({ searchParams }: PageProps<"/blog">) {
  return (
    <main>
      <Suspense
        fallback={
          <>
            <Masthead placeholder />
            <SectionNavPlaceholder />
            <p className="page-pad mx-auto max-w-7xl py-10 text-sm text-muted">Loading the blog…</p>
          </>
        }
      >
        <Front searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Front({ searchParams }: { searchParams: Promise<Raw> }) {
  const raw = await searchParams;
  const tag = one(raw.tag).trim().toLowerCase().slice(0, 40);
  const guides = !tag && one(raw.type) === "guides";
  const keyword = guides || tag ? "" : one(raw.keyword).slice(0, 80);
  const page = Math.max(1, Math.min(500, Number.parseInt(one(raw.page), 10) || 1));
  const [data, all] = await Promise.all([
    getPosts({ kind: guides ? "guide" : "all", keyword, tag, limit: PER_PAGE, offset: (page - 1) * PER_PAGE }),
    getPosts({ limit: 1 }), // every topic, for the section bar
  ]);
  const sections = all.keywords.length ? all.keywords : data.keywords;
  // Show the section under its stored spelling ("ai music" → "AI music").
  const topic = keyword ? (sections.find((k) => k.toLowerCase() === keyword.toLowerCase()) ?? keyword) : "";

  if (data.error) {
    return (
      <>
        <Masthead tag={tag || undefined} />
        <SectionNavPlaceholder />
        <div className="page-pad mx-auto max-w-7xl py-10">
          <ApiDown what="The blog" />
        </div>
      </>
    );
  }

  const pages = Math.max(1, Math.ceil(data.total / PER_PAGE));
  const { items } = data;
  const [lead, ...others] = items;
  const tops = others.slice(0, 2);
  // The wire lists news stories: from the other posts (the lead's are on its cover); if thin, include the lead's.
  const wire = latestStories(others).length >= 4 ? latestStories(others) : latestStories(items);
  const front = !topic && !guides && !tag;

  return (
    <>
      <Masthead topic={topic || undefined} guides={guides} tag={tag || undefined} />
      {sections.length ? <SectionNav keywords={sections} active={topic} guides={guides} /> : <SectionNavPlaceholder />}

      <div className="page-pad mx-auto max-w-7xl py-10 md:py-12">
        {items.length === 0 ? (
          <div className="card px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold">Nothing here yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted">
              New news roundups and guides are written every day.{" "}
              <Link href="/tools" className="font-medium text-signal hover:underline">Browse AI tools</Link> meanwhile.
            </p>
          </div>
        ) : page === 1 ? (
          <>
            <div className={`grid gap-10 ${wire.length ? "lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}>
              <div>
                <LeadStory post={lead} />
                {tops.length ? (
                  <div className="mt-10 grid gap-8 border-t border-border pt-8 sm:grid-cols-2">
                    {tops.map((p) => (
                      <TopStory key={p.slug} post={p} />
                    ))}
                  </div>
                ) : null}
              </div>
              {wire.length ? (
                <LatestRail items={wire} title={others.some((p) => p.kind !== "guide") ? "Latest stories" : "In this roundup"} />
              ) : null}
            </div>

            {front ? <TopicSections keywords={sections} posts={items} /> : null}

            {others.length > 2 ? (
              <section aria-labelledby="more" className="mt-16">
                <RuleHeading id="more">{topic ? `More on ${topic}` : tag ? `More tagged “${tag}”` : guides ? "More guides" : "More from the blog"}</RuleHeading>
                <div className="mt-4">
                  <Archive posts={others.slice(2)} />
                </div>
              </section>
            ) : null}

            {front ? <Outlets posts={items} /> : null}
          </>
        ) : (
          <section aria-labelledby="archive">
            <RuleHeading id="archive">Older posts</RuleHeading>
            <div className="mt-4">
              <Archive posts={items} />
            </div>
          </section>
        )}

        {pages > 1 ? (
          <nav aria-label="Pages" className="mt-10 flex items-center justify-between gap-3 text-sm">
            {page > 1 ? (
              <Link href={newsHref(topic, page - 1, guides, tag)} className="inline-flex min-h-11 items-center font-medium text-signal hover:underline">
                ← Newer posts
              </Link>
            ) : <span />}
            <span className="tabular-nums text-muted">Page {page} of {pages}</span>
            {page < pages ? (
              <Link href={newsHref(topic, page + 1, guides, tag)} className="inline-flex min-h-11 items-center font-medium text-signal hover:underline">
                Older posts →
              </Link>
            ) : <span />}
          </nav>
        ) : null}
      </div>
    </>
  );
}
