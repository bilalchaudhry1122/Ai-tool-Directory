"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { getBlogRevision, saveBlogPost } from "@/app/admin/actions";
import type { AdminBlogPost, AdminMedia, AdminRevision, BlogKeywordRow } from "@/lib/admin-types";
import { postOutline } from "@/lib/post-outline";
import { readabilityReport } from "@/lib/readability";
import { seoReport } from "@/lib/seo-check";
import { draftFrom, fmtLocal, payload, slugify, useNow, type Draft, type Editable, type Point, type Question } from "./editor-draft";
import { Chips, RichTextArea, ScoreBadge } from "./editor-fields";
import { HeadingOutline, PostSettings, Revisions, SeoPanel, type PickerMode } from "./editor-panels";
import { MediaPicker } from "./media-picker";
import { btnDanger, btnPrimary, btnSecondary, inputCls } from "./ui";

type Picker = { mode: PickerMode | "insert"; insert?: (pic: { id: string; alt: string }) => void } | null;

export function BlogEditor({ post, siteUrl, topics, media: initialMedia, revisions, keyphrases }: {
  post: AdminBlogPost;
  siteUrl: string;
  topics: BlogKeywordRow[];
  media: AdminMedia[];
  revisions: AdminRevision[];
  /** Focus keywords of all posts (for "not used by another post"). */
  keyphrases: { id: string; title: string | null; focus_keyword: string }[];
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(post as Editable));
  const [state, dispatch, pending] = useActionState(saveBlogPost.bind(null, post.id), undefined);
  const [, startTransition] = useTransition();
  const [media, setMedia] = useState(initialMedia);
  const [picker, setPicker] = useState<Picker>(null);
  const [loaded, setLoaded] = useState<{ id: string; at: string; error?: string } | null>(null);
  const [loadingRev, setLoadingRev] = useState<string | null>(null);
  const now = useNow();
  const json = JSON.stringify(payload(draft));
  const [initialJson] = useState(json);
  // The last version saved: the one the latest successful save sent, else what the page loaded.
  const savedJson = state?.ok && state.values?.post ? state.values.post : initialJson;
  const dirty = json !== savedJson;
  const live = post.status === "published";
  const scheduled = post.status === "scheduled";
  const isGuide = post.kind === "guide";
  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const featured = draft.featured_image_id ? mediaById.get(draft.featured_image_id) : undefined;
  const future = now > 0 && draft.published_at !== "" && new Date(draft.published_at).getTime() > now + 60_000;

  const report = useMemo(
    () =>
      seoReport({
        kind: post.kind,
        title: draft.title,
        seoTitle: draft.seo_title,
        metaDescription: draft.meta_description,
        summary: draft.summary,
        slug: draft.slug,
        focusKeyword: draft.focus_keyword,
        relatedKeywords: draft.related_keywords,
        content: { intro: draft.intro, points: draft.points, takeaway: draft.takeaway, faq: draft.faq },
        sourceCount: post.sources?.length ?? 0,
        toolCount: post.tool_slugs?.length ?? 0,
        featuredAlt: featured ? featured.alt : null,
        noindex: draft.noindex,
        cornerstone: draft.cornerstone,
        otherKeyphrases: keyphrases
          .filter((k) => k.id !== post.id)
          .map((k) => ({ title: k.title ?? "Untitled", keyword: k.focus_keyword })),
      }),
    [draft, post.kind, post.sources, post.tool_slugs, post.id, featured, keyphrases],
  );
  const outline = useMemo(
    () => postOutline({
      kind: post.kind, title: draft.title, toolCount: post.tool_slugs?.length ?? 0,
      content: { intro: draft.intro, points: draft.points, takeaway: draft.takeaway, faq: draft.faq },
    }),
    [post.kind, post.tool_slugs, draft.title, draft.intro, draft.points, draft.takeaway, draft.faq],
  );
  const readability = useMemo(
    () => readabilityReport({ content: { intro: draft.intro, points: draft.points, takeaway: draft.takeaway, faq: draft.faq } }),
    [draft.intro, draft.points, draft.takeaway, draft.faq],
  );

  // Leaving the page with unsaved changes asks first (like WordPress).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function submit(intent: "save" | "publish" | "update" | "unpublish") {
    const fd = new FormData();
    fd.set("intent", intent);
    fd.set("post", json);
    setLoaded(null);
    startTransition(() => dispatch(fd));
  }

  // Ctrl/Cmd + S saves (a draft stays a draft, a live or scheduled post is updated).
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        submitRef.current(live || scheduled ? "update" : "save");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [live, scheduled]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setPoint = (i: number, patch: Partial<Point>) =>
    setDraft((d) => ({ ...d, points: d.points.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const movePoint = (i: number, by: -1 | 1) =>
    setDraft((d) => {
      const points = [...d.points];
      const [p] = points.splice(i, 1);
      points.splice(i + by, 0, p);
      return { ...d, points };
    });
  const setQuestion = (i: number, patch: Partial<Question>) =>
    setDraft((d) => ({ ...d, faq: d.faq.map((q, j) => (j === i ? { ...q, ...patch } : q)) }));
  const pickImage = (insert: (pic: { id: string; alt: string }) => void) => setPicker({ mode: "insert", insert });

  function chosen(m: AdminMedia) {
    if (picker?.mode === "featured") set("featured_image_id", m.id);
    else if (picker?.mode === "social") set("og_image_id", m.id);
    else picker?.insert?.(m);
    setPicker(null);
  }

  async function loadRevision(r: AdminRevision) {
    if (dirty && !window.confirm("Load this version? Your unsaved changes will be replaced.")) return;
    setLoadingRev(r.id);
    const res = await getBlogRevision(r.id);
    setLoadingRev(null);
    if (!res.data) return setLoaded({ id: r.id, at: r.created_at, error: res.error ?? "Could not load that version." });
    setDraft(draftFrom(res.data as Editable, post.keyword));
    setLoaded({ id: r.id, at: r.created_at });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const host = siteUrl.replace(/^https?:\/\//, "");
  const minutes = Math.max(1, Math.round(report.words / 220));
  const status = scheduled ? "Scheduled" : live ? "Published" : post.status === "rejected" ? "Rejected" : "Draft";
  const richProps = { onPickImage: pickImage };

  return (
    <div className="grid gap-6">
      {/* Toolbar: always visible while you write */}
      <div className="sticky top-0 z-20 -mx-2 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-border bg-background/95 px-2 py-3 backdrop-blur">
        <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-semibold">
            {status}
            {scheduled && now ? <span className="font-normal text-muted"> · {fmtLocal(post.published_at)}</span> : null}
          </span>
          <ScoreBadge label="SEO" score={report.score} rating={report.rating} />
          <ScoreBadge label="Readability" score={readability.score} rating={readability.rating} />
          <span className="whitespace-nowrap text-muted">{report.words} words · {minutes} min read</span>
          {dirty ? <span className="text-[#b45309]">Unsaved changes</span> : null}
          {state?.error ? (
            <span role="alert" className="text-[#b91c1c]">{state.error}</span>
          ) : state?.ok && !dirty ? (
            <span role="status" className="text-signal">{state.ok}</span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {live && post.slug ? (
            <Link href={`/blog/${post.slug}`} target="_blank" className={btnSecondary}>View post</Link>
          ) : (
            <Link href={`/admin/preview/${post.id}`} target="_blank" className={btnSecondary}
              title={dirty ? "Shows the last saved version; save first to see your changes" : undefined}>
              Preview
            </Link>
          )}
          {live || scheduled ? (
            <>
              <button type="button" disabled={pending} onClick={() => submit("unpublish")} className={btnSecondary}>
                Switch to draft
              </button>
              <button type="button" disabled={pending} onClick={() => submit("update")} className={btnPrimary}>
                {pending ? "Saving…" : live && future ? "Schedule" : "Update"}
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={pending} onClick={() => submit("save")} className={btnSecondary}>
                {pending ? "Saving…" : "Save draft"}
              </button>
              <button type="button" disabled={pending} onClick={() => submit("publish")} className={btnPrimary}>
                {future ? "Schedule" : "Publish"}
              </button>
            </>
          )}
        </div>
      </div>

      {loaded ? (
        <p role="status" className={`rounded-sm border px-4 py-3 text-sm ${loaded.error ? "border-[#b91c1c]/40 text-[#b91c1c]" : "border-signal/40 bg-signal-soft text-foreground"}`}>
          {loaded.error ?? `Loaded the version from ${fmtLocal(loaded.at)}. Nothing is saved until you press ${live || scheduled ? "Update" : "Save draft"}.`}
        </p>
      ) : null}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        {/* ---- Writing area ---- */}
        <div className="grid min-w-0 gap-6">
          <label className="grid gap-1">
            <span className="text-sm font-medium">Title <span className="font-normal text-muted">· the page’s only H1 heading</span></span>
            <input
              value={draft.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={200}
              className={`${inputCls} font-display text-xl font-semibold tracking-tight`}
            />
          </label>

          <div className="grid gap-1">
            <label htmlFor="slug" className="text-sm font-medium">Web address</label>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted">{host}/blog/</span>
              <input
                id="slug"
                value={draft.slug}
                onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"))}
                maxLength={120}
                className={`${inputCls} min-w-56 flex-1 font-mono text-sm`}
              />
              <button type="button" onClick={() => set("slug", slugify(draft.focus_keyword || draft.title))}
                className={btnSecondary}>
                {draft.focus_keyword ? "Make from keyword" : "Make from title"}
              </button>
            </div>
            {post.slug && draft.slug !== post.slug && (live || post.published_at) ? (
              <p className="text-sm text-[#b45309]">
                The old address keeps working: it sends readers to the new one.
              </p>
            ) : null}
          </div>

          <label className="grid gap-1">
            <span className="text-sm font-medium">Excerpt</span>
            <span className="text-xs text-muted">Shown on blog cards and lists. 1–2 sentences.</span>
            <textarea value={draft.summary} onChange={(e) => set("summary", e.target.value)} rows={3} maxLength={600}
              className={`${inputCls} leading-relaxed`} />
          </label>
          <RichTextArea label="Introduction" hint="The opening paragraph. Mention the focus keyword here." value={draft.intro}
            onChange={(v) => set("intro", v)} rows={5} max={5000} base={1} {...richProps} />

          <fieldset className="grid gap-4">
            <legend className="font-display mb-2 text-lg font-semibold">Sections <span className="text-sm font-normal text-muted">· each heading is an H2</span></legend>
            {draft.points.map((pt, i) => (
              <div key={i} className="card grid gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-muted">Section {i + 1}</span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => movePoint(i, -1)} disabled={i === 0}
                      className={`${btnSecondary} min-h-9 px-3`} aria-label={`Move section ${i + 1} up`}>↑</button>
                    <button type="button" onClick={() => movePoint(i, 1)} disabled={i === draft.points.length - 1}
                      className={`${btnSecondary} min-h-9 px-3`} aria-label={`Move section ${i + 1} down`}>↓</button>
                    <button type="button"
                      onClick={() => setDraft((d) => ({ ...d, points: d.points.filter((_, j) => j !== i) }))}
                      className={`${btnDanger} min-h-9 px-3`} aria-label={`Delete section ${i + 1}`}>Delete</button>
                  </div>
                </div>
                <input value={pt.heading} onChange={(e) => setPoint(i, { heading: e.target.value })} maxLength={200}
                  placeholder="Section heading (H2)" aria-label={`Section ${i + 1} heading (H2)`}
                  className={`${inputCls} font-semibold`} />
                <RichTextArea label={`Section ${i + 1} text`} hideLabel value={pt.body} onChange={(v) => setPoint(i, { body: v })}
                  rows={6} max={10000} {...richProps} />
                {isGuide ? (
                  <Chips label="Tools shown with this section" options={(post.tool_slugs ?? []).map((s) => ({ value: s, label: s }))}
                    selected={pt.tools} onChange={(tools) => setPoint(i, { tools: tools.slice(0, 3) })} />
                ) : (
                  <Chips label="Based on sources" options={(post.sources ?? []).map((s) => ({ value: s.n, label: `${s.n} · ${s.site}` }))}
                    selected={pt.sources} onChange={(sources) => setPoint(i, { sources })} />
                )}
              </div>
            ))}
            <button type="button" className={`${btnSecondary} justify-self-start`}
              onClick={() => setDraft((d) => ({ ...d, points: [...d.points, { heading: "", body: "", sources: [], tools: [] }] }))}>
              + Add section
            </button>
          </fieldset>

          <RichTextArea label={isGuide ? "How to choose" : "What it means for you"} value={draft.takeaway}
            onChange={(v) => set("takeaway", v)} rows={4} max={5000} {...richProps} />

          <fieldset className="grid gap-4">
            <legend className="font-display mb-2 text-lg font-semibold">Questions and answers <span className="text-sm font-normal text-muted">· each question is an H3</span></legend>
            {draft.faq.map((q, i) => (
              <div key={i} className="card grid gap-2 p-4">
                <div className="flex items-start gap-2">
                  <input value={q.question} onChange={(e) => setQuestion(i, { question: e.target.value })} maxLength={300}
                    placeholder="Question (H3)" aria-label={`Question ${i + 1} (H3)`} className={`${inputCls} font-medium`} />
                  <button type="button" onClick={() => setDraft((d) => ({ ...d, faq: d.faq.filter((_, j) => j !== i) }))}
                    className={`${btnDanger} min-h-11 px-3`} aria-label={`Delete question ${i + 1}`}>Delete</button>
                </div>
                <RichTextArea label={`Answer ${i + 1}`} hideLabel value={q.answer} onChange={(v) => setQuestion(i, { answer: v })}
                  rows={3} max={3000} base={3} />
              </div>
            ))}
            <button type="button" className={`${btnSecondary} justify-self-start`} disabled={draft.faq.length >= 12}
              onClick={() => setDraft((d) => ({ ...d, faq: [...d.faq, { question: "", answer: "" }] }))}>
              + Add question
            </button>
          </fieldset>

          <details className="rounded-sm border border-border bg-surface px-4 py-3 text-sm text-muted">
            <summary className="cursor-pointer font-medium text-foreground">Formatting help</summary>
            <ul className="mt-2 grid gap-1">
              <li>The buttons above each text box add the marks for you. Ctrl + B bold, Ctrl + I italic, Ctrl + K link, Ctrl + S save.</li>
              <li>Blank line = new paragraph · <code>**bold**</code> · <code>*italic*</code></li>
              <li><code>[link text](/tools/tool-name)</code> for our own pages · <code>[link text](https://…)</code> for other websites</li>
              <li>
                Headings: pick a level in the Heading menu (or Ctrl + Alt + 2…6; Ctrl + Alt + 0 for normal text). In the
                text that is <code>## Heading</code> (H2) to <code>###### Heading</code> (H6). The title is the only H1,
                sections are H2 and questions are H3, so headings inside a section start at H3. Levels follow each other
                (H2 → H3 → H4); a skipped level is moved up automatically, and “Heading structure” on the right shows the result.
              </li>
              <li>Lines starting with <code>- </code> or <code>1. </code> make lists · <code>&gt; </code> makes a quote</li>
              <li><code>![alt text](/media/…)</code> is a picture (use the Picture button); add <code>&quot;Caption&quot;</code> after the address for a caption.</li>
            </ul>
          </details>
        </div>

        {/* ---- Sidebar: post settings, SEO, revisions ---- */}
        <aside className="grid content-start gap-5 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1" aria-label="Post settings and SEO">
          <PostSettings draft={draft} set={set} post={post} topics={topics} media={mediaById} now={now}
            onPick={(mode) => setPicker({ mode })} />
          <SeoPanel draft={draft} set={set} post={post} host={host} report={report} readability={readability}
            media={mediaById} onPick={(mode) => setPicker({ mode })} />
          <HeadingOutline outline={outline} />
          <Revisions revisions={revisions} onLoad={loadRevision} loading={loadingRev} now={now} />
        </aside>
      </div>

      <MediaPicker
        open={picker !== null}
        title={picker?.mode === "featured" ? "Featured image" : picker?.mode === "social" ? "Social image" : "Add a picture"}
        media={media}
        setMedia={setMedia}
        onChoose={chosen}
        onClose={() => setPicker(null)}
      />
    </div>
  );
}
