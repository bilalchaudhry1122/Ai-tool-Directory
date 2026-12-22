import Link from "next/link";
import { Suspense } from "react";
import { AddKeywordForm, BlogSettingsForm } from "@/components/admin/forms";
import { btnDanger, btnPrimary, btnSecondary, Empty, Explainer, fmtDate, Loading, PageHeader, Status, td, th } from "@/components/admin/ui";
import { adminFetch } from "@/lib/admin-api";
import type { AdminBlogPost, AdminSettings, BlogKeywordRow, BlogSettings } from "@/lib/admin-types";
import { seoInputFromPost, seoReport } from "@/lib/seo-check";
import { deleteBlogKeyword, toggleBlogKeyword, writeBlogNow } from "../../actions";

export const metadata = { title: "Blog" };

const TABS = [
  ["", "All"],
  ["draft", "Drafts"],
  ["scheduled", "Scheduled"],
  ["published", "Published"],
  ["rejected", "Rejected"],
] as const;

const SEO_COLOR = { good: "text-[#15803d]", ok: "text-[#b45309]", bad: "text-[#b91c1c]" } as const;

function SeoScore({ post }: { post: AdminBlogPost }) {
  if (!post.title || !post.content?.points?.length) return <span className="text-muted">—</span>;
  const r = seoReport(seoInputFromPost(post));
  return (
    <span className={`font-semibold tabular-nums ${SEO_COLOR[r.rating]}`}>
      {r.score}
      <span className="sr-only"> out of 100</span>
    </span>
  );
}

async function Settings() {
  const s = await adminFetch<AdminSettings & BlogSettings>("/admin/settings");
  return <BlogSettingsForm settings={s} />;
}

async function Keywords() {
  const { items } = await adminFetch<{ items: BlogKeywordRow[] }>("/admin/blog/keywords");
  return (
    <>
      {items.length === 0 ? (
        <Empty title="No topics yet">Add a topic below. The robots write about each topic in turn.</Empty>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">Blog topics</caption>
            <thead>
              <tr>
                <th scope="col" className={th}>Topic</th>
                <th scope="col" className={th}>Type</th>
                <th scope="col" className={`${th} text-right`}>Live posts</th>
                <th scope="col" className={th}>Last tried</th>
                <th scope="col" className={th}>Enabled</th>
                <th scope="col" className={th}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((k) => (
                <tr key={k.id}>
                  <td className={`${td} font-medium`}>{k.keyword}</td>
                  <td className={`${td} text-muted`}>{k.kind === "guide" ? "Guide" : "News"}</td>
                  <td className={`${td} text-right tabular-nums`}>{k.published}</td>
                  <td className={`${td} text-muted`}>{k.last_run_at ? fmtDate(k.last_run_at) : "Not yet"}</td>
                  <td className={td}>
                    <form action={toggleBlogKeyword.bind(null, k.id, !k.enabled)}>
                      <button type="submit" className={btnSecondary} aria-label={`${k.enabled ? "Turn off" : "Turn on"} ${k.keyword}`}>
                        {k.enabled ? "On · turn off" : "Off · turn on"}
                      </button>
                    </form>
                  </td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-2">
                      <form action={writeBlogNow.bind(null, k.id, k.kind)}>
                        <button type="submit" className={btnPrimary}>Write now</button>
                      </form>
                      <form action={deleteBlogKeyword.bind(null, k.id)}>
                        <button type="submit" className={btnDanger} aria-label={`Delete ${k.keyword}`}>Delete</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-6">
        <AddKeywordForm />
      </div>
    </>
  );
}

async function Posts({ status }: { status: string }) {
  const q = status ? `?status=${status}` : "";
  const { items, counts } = await adminFetch<{ items: AdminBlogPost[]; counts: Record<string, number> }>(
    `/admin/blog/posts${q}`,
  );
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <>
      <nav aria-label="Post status" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([key, label]) => {
          const n = key ? counts[key] ?? 0 : total;
          const active = key === status;
          return (
            <Link
              key={key || "all"}
              href={key ? `/admin/blog?status=${key}` : "/admin/blog"}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-sm border px-3 text-sm font-medium ${
                active ? "border-signal bg-signal-soft text-signal" : "border-border bg-surface hover:border-signal"
              }`}
            >
              {label} <span className="tabular-nums text-muted">{n}</span>
            </Link>
          );
        })}
      </nav>
      {items.length === 0 ? (
        <Empty title="Nothing here">Posts appear here as the robot writes them, as drafts for you to edit.</Empty>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <caption className="sr-only">Blog posts</caption>
            <thead>
              <tr>
                <th scope="col" className={th}>Post</th>
                <th scope="col" className={th}>Status</th>
                <th scope="col" className={`${th} text-right`}>SEO</th>
                <th scope="col" className={th}>Note</th>
                <th scope="col" className={th}>Date</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id}>
                  <td className={td}>
                    <Link href={`/admin/blog/${p.id}`} className="block font-medium hover:text-signal">
                      {p.title ?? <span className="text-muted">No post written</span>}
                    </Link>
                    {p.pinned || p.cornerstone || p.noindex ? (
                      <span className="mt-0.5 flex flex-wrap gap-1.5 text-xs font-medium">
                        {p.pinned ? <span className="rounded-full bg-signal-soft px-2 py-0.5 text-signal">Pinned</span> : null}
                        {p.cornerstone ? <span className="rounded-full bg-background px-2 py-0.5 text-muted">Cornerstone</span> : null}
                        {p.noindex ? <span className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-[#92400e]">Hidden from Google</span> : null}
                      </span>
                    ) : null}
                    <span className="block text-muted">
                      {p.kind === "guide" ? "Guide" : `News · ${p.source_count} sources`} · {p.keyword}
                    </span>
                    {p.title ? (
                      <span className="mt-1 flex flex-wrap gap-x-3 text-sm">
                        <Link href={`/admin/blog/${p.id}`} className="font-medium text-signal hover:underline">
                          {p.status === "rejected" ? "Open" : "Edit"}
                        </Link>
                        {p.status === "published" && p.slug ? (
                          <Link href={`/blog/${p.slug}`} target="_blank" className="font-medium text-signal hover:underline">View</Link>
                        ) : p.status === "draft" || p.status === "scheduled" ? (
                          <Link href={`/admin/preview/${p.id}`} target="_blank" className="font-medium text-signal hover:underline">Preview</Link>
                        ) : null}
                      </span>
                    ) : null}
                  </td>
                  <td className={td}><Status value={p.status} /></td>
                  <td className={`${td} text-right`}><SeoScore post={p} /></td>
                  <td className={`${td} max-w-sm text-muted`}>
                    {p.edited_at ? `Edited by you ${fmtDate(p.edited_at)}` : p.decision?.admin_reason ?? p.decision?.reasons?.[0] ?? "—"}
                  </td>
                  <td className={`${td} whitespace-nowrap text-muted`}>
                    {p.status === "published" && p.published_at
                      ? `Published ${fmtDate(p.published_at)}`
                      : p.status === "scheduled" && p.published_at
                        ? `Goes live ${fmtDate(p.published_at)}`
                        : `Written ${fmtDate(p.created_at)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

async function PostsSection({ searchParams }: { searchParams: Promise<{ status?: string | string[] }> }) {
  const raw = (await searchParams).status;
  const value = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const status = TABS.some(([k]) => k === value) ? value : "";
  return <Posts status={status} />;
}

export default function BlogAdminPage({ searchParams }: PageProps<"/admin/blog">) {
  return (
    <>
      <PageHeader title="Blog" sub="News roundups and guides, both shown on the Blog, written by AI for the topics you choose.">
        <form action={writeBlogNow.bind(null, null, "news")}>
          <button type="submit" className={btnSecondary}>Write news now</button>
        </form>
        <form action={writeBlogNow.bind(null, null, "guide")}>
          <button type="submit" className={btnSecondary}>Write a guide now</button>
        </form>
      </PageHeader>
      <Explainer>
        <p>
          <strong>Works like WordPress:</strong> the robots write each post as a <strong>draft</strong>. Open it with{" "}
          <strong>Edit</strong> to change the text and pictures, set the post settings (date or schedule, topic, tags,
          author, featured image, pin), the SEO, readability, social and advanced options, then press{" "}
          <strong>Publish</strong> or <strong>Schedule</strong>. Every save keeps a revision you can go back to. The SEO
          column shows each post&apos;s score (green 80+).
        </p>
        <p>
          You choose <strong>keywords</strong> (topics). A few times a day the robot takes the keyword that has waited
          longest, collects this week&apos;s news about it from public news feeds and Hacker News, reads the articles
          (only where the site&apos;s robots.txt allows) and has the AI write a short roundup in its own words.
        </p>
        <p>
          <strong>Checks before anything goes live:</strong> at least 3 readable sources; every point must name the
          sources it is based on (links come only from those sources, never from the AI); wording must not be copied;
          the post must be on topic and not repeat a recent post. Posts that pass are saved as{" "}
          <strong>Drafts</strong> for you (unless auto-publish is on); failed attempts are kept under Rejected with
          the reason.
        </p>
        <p>
          <strong>Guides (the Blog)</strong> are different: once a day the guide robot takes a guide topic, finds our
          own live listings that fit it (same category, never adult or gambling sites) and has the AI write a guide
          that compares them by use case and price, using only what our listings say. Checks: at least 3 of our listed
          tools covered, only real listings linked, wording not copied from the listings, and not a repeat of a recent
          guide.
        </p>
        <p>
          <strong>Automatic SEO:</strong> every new post (news and guides) arrives with its SEO already done: a focus
          keyword that appears in the title and introduction (one no other post uses, where possible), an SEO title
          that fits Google (60 characters with the site name), a 120–160 character meta description, a short web
          address with the keyword, related keywords, tags, and links to our own tool and category pages. You can change
          any of it. For older posts, open the post and press <strong>Run Auto SEO</strong> in the SEO panel.
        </p>
        <p>
          It uses the same free AI allowance as the tool listings. &quot;Write now&quot; works even when the robot is
          off or today&apos;s posts are done, and the post appears below within a minute or two.
        </p>
      </Explainer>

      <section aria-labelledby="blog-settings" className="mb-10">
        <h2 id="blog-settings" className="font-display mb-3 text-lg font-semibold">Settings</h2>
        <Suspense fallback={<Loading />}>
          <Settings />
        </Suspense>
      </section>

      <section aria-labelledby="keywords" className="mb-10 border-t border-border pt-6">
        <h2 id="keywords" className="font-display mb-3 text-lg font-semibold">Topics</h2>
        <Suspense fallback={<Loading />}>
          <Keywords />
        </Suspense>
      </section>

      <section aria-labelledby="posts" className="border-t border-border pt-6">
        <h2 id="posts" className="font-display mb-3 text-lg font-semibold">Posts</h2>
        <Suspense fallback={<Loading />}>
          <PostsSection searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}
