import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BlogEditor } from "@/components/admin/blog-editor";
import { btnDanger, btnPrimary, Explainer, fmtDate, inputCls, Loading, PageHeader, Status } from "@/components/admin/ui";
import { adminFetch, ApiError } from "@/lib/admin-api";
import type { AdminBlogPost, AdminMedia, AdminRevision, BlogKeywordRow } from "@/lib/admin-types";
import { SITE_URL } from "@/lib/api";
import { rejectBlogPost, restoreBlogPost } from "../../../actions";

export const metadata = { title: "Edit post" };

type Keyphrase = { id: string; title: string | null; focus_keyword: string; status: string };

async function Body({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let p: AdminBlogPost;
  let extra: [{ items: BlogKeywordRow[] }, { items: AdminMedia[] }, { items: AdminRevision[] }, { items: Keyphrase[] }];
  try {
    // One round of requests in parallel (the database is far away).
    [p, ...extra] = await Promise.all([
      adminFetch<AdminBlogPost>(`/admin/blog/posts/${id}`),
      adminFetch<{ items: BlogKeywordRow[] }>("/admin/blog/keywords"),
      adminFetch<{ items: AdminMedia[] }>("/admin/blog/media"),
      adminFetch<{ items: AdminRevision[] }>(`/admin/blog/posts/${id}/revisions`),
      adminFetch<{ items: Keyphrase[] }>("/admin/blog/keyphrases"),
    ]);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  const [topics, media, revisions, keyphrases] = extra;
  const hasText = Boolean(p.title && p.content?.points?.length);
  const d = p.decision;
  const kind = p.kind === "guide" ? "Guide" : "News roundup";
  const edited = p.edited_at ? ` · last edited ${fmtDate(p.edited_at)}` : "";

  return (
    <>
      <PageHeader
        title={hasText ? `Edit: ${p.title}` : "Attempt without a post"}
        sub={`${kind} · topic “${p.keyword}” · written by the robot ${fmtDate(p.created_at)}${edited}`}
      />

      {p.status === "rejected" ? (
        <section className="mb-8 grid max-w-3xl gap-3 rounded-sm border border-border bg-surface p-4 text-sm">
          <div className="flex flex-wrap items-center gap-3"><Status value="rejected" /> This post is not on the site.</div>
          {hasText ? (
            <form action={restoreBlogPost.bind(null, p.id)}>
              <button type="submit" className={btnPrimary}>Restore as draft and edit</button>
            </form>
          ) : (
            <p className="text-muted">The robot could not write a post here, so there is nothing to edit.</p>
          )}
        </section>
      ) : null}

      {hasText && p.status !== "rejected" ? (
        <BlogEditor post={p} siteUrl={SITE_URL} topics={topics.items} media={media.items} revisions={revisions.items}
          keyphrases={keyphrases.items} />
      ) : null}

      <details className="mt-10 max-w-3xl border-t border-border pt-4">
        <summary className="cursor-pointer font-display text-lg font-semibold">How the robot made this</summary>
        <div className="mt-3 grid gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            {d?.copy_ratio !== undefined ? <span className="text-muted">Copied wording: {Math.round((d.copy_ratio ?? 0) * 100)}%</span> : null}
            {d?.confidence != null ? <span className="text-muted">AI confidence: {d.confidence.toFixed(2)}</span> : null}
            {d?.model ? <span className="text-muted">Model: {d.model}</span> : null}
          </div>
          <ul className="list-disc pl-5 text-muted">
            {(d?.reasons ?? []).map((r) => <li key={r}>{r}</li>)}
            {d?.admin_reason ? <li>Admin: {d.admin_reason}</li> : null}
          </ul>
          {d?.seo?.length ? (
            <>
              <h3 className="mt-2 font-semibold">Automatic SEO</h3>
              <ul className="list-disc pl-5 text-muted">
                {d.seo.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </>
          ) : null}
          {p.sources?.length ? (
            <>
              <h3 className="mt-2 font-semibold">Sources the robot read</h3>
              <ol className="grid gap-1">
                {p.sources.map((s) => (
                  <li key={s.n}>
                    {s.n}.{" "}
                    <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-signal hover:underline">
                      {s.title}
                    </a>{" "}
                    <span className="text-muted">· {s.site} · {fmtDate(s.published_at)}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          {p.tool_slugs?.length ? (
            <p className="mt-2 text-muted">
              {p.kind === "guide" ? "Tools in this guide" : "Tools suggested"}:{" "}
              {p.tool_slugs.map((s, i) => (
                <span key={s}>{i ? ", " : ""}<Link href={`/tools/${s}`} className="text-signal hover:underline">{s}</Link></span>
              ))}
            </p>
          ) : null}
          {p.old_slugs?.length ? (
            <p className="mt-2 text-muted">Old addresses that redirect here: {p.old_slugs.map((s) => `/blog/${s}`).join(", ")}</p>
          ) : null}
        </div>
      </details>

      {p.status !== "rejected" && hasText ? (
        <section className="mt-8 max-w-3xl border-t border-border pt-6">
          <h2 className="font-display mb-2 text-lg font-semibold">Reject this post</h2>
          <p className="mb-3 text-sm text-muted">
            {p.status === "published"
              ? "Takes the post off the site and moves it to Rejected. To only hide it for a while, use “Switch to draft” instead."
              : "Moves the draft to Rejected. You can restore it later."}
          </p>
          <form action={rejectBlogPost.bind(null, p.id)} className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 text-sm">
              <span className="mb-1 block font-medium">Reason (optional)</span>
              <input name="reason" maxLength={300} className={inputCls} />
            </label>
            <button type="submit" className={btnDanger}>Reject</button>
          </form>
        </section>
      ) : null}
    </>
  );
}

export default function BlogPostAdminPage({ params }: PageProps<"/admin/blog/[id]">) {
  return (
    <>
      <Link href="/admin/blog" className="mb-4 inline-block text-sm font-medium text-signal hover:underline">← All blog posts</Link>
      <Explainer title="How editing works">
        <p>
          The robot writes every post as a <strong>draft</strong>. Edit the text (the bar above each text box adds
          bold, links, headings H2–H6, lists, quotes and pictures), then work down the right-hand side like in WordPress:
        </p>
        <ul className="list-disc pl-5">
          <li><strong>Post settings</strong>: publish date (a future time schedules the post), topic, tags, author, featured image, pin to the top of the blog.</li>
          <li><strong>SEO</strong>: focus keyword, related keywords, SEO title, meta description, Google preview and the checklist. <strong>Run Auto SEO</strong> fills all of these in for you (and links the text to our own tool pages); check the result, then save. The robots already do this for every new post.</li>
          <li><strong>Readability</strong>: sentence and paragraph length, passive voice, transition words, reading ease.</li>
          <li><strong>Social</strong>: the title, text and picture Facebook, X, LinkedIn and WhatsApp show.</li>
          <li><strong>Advanced</strong>: hide from Google, link following, article type, canonical URL, breadcrumb title, cornerstone.</li>
          <li><strong>Heading structure</strong>: every heading the page will have, H1 to H6, in order. The title is the only H1, sections are H2, questions H3; no level is ever skipped.</li>
          <li><strong>Revisions</strong>: a copy is kept at every save (and the robot&apos;s original), so you can go back.</li>
        </ul>
        <p>
          Then press <strong>Publish</strong> (or <strong>Schedule</strong>). A live post can be changed any time with
          <strong> Update</strong>, or taken off the site with <strong>Switch to draft</strong>. <strong>Preview</strong>
          shows the last saved version exactly as visitors will see it.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body params={params} />
      </Suspense>
    </>
  );
}
