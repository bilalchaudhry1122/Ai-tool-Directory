"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { autoSeoBlogPost } from "@/app/admin/actions";
import { PostCover } from "@/components/post-cover";
import type { AdminBlogPost, AdminMedia, AdminRevision, BlogKeywordRow } from "@/lib/admin-types";
import type { Outline } from "@/lib/post-outline";
import type { ReadabilityReport } from "@/lib/readability";
import { SITE_SUFFIX, type SeoReport } from "@/lib/seo-check";
import { FIELD_LABELS, fmtLocal, toLocalInput, type Draft, type SchemaType } from "./editor-draft";
import { CheckList, Counter, Field, RATING, TagInput, YesNo } from "./editor-fields";
import { btnSecondary, inputCls } from "./ui";

type SetFn = <K extends keyof Draft>(key: K, value: Draft[K]) => void;
export type PickerMode = "featured" | "social";

const card = "card grid gap-4 p-4";
const h2 = "font-display text-lg font-semibold";

function Thumb({ m, alt }: { m: AdminMedia; alt?: string }) {
  return (
    <Image src={`/media/${m.id}`} alt={alt ?? m.alt} width={m.width} height={m.height} sizes="352px"
      className="aspect-[1.91/1] h-auto w-full rounded-sm border border-border object-cover" />
  );
}

/** WordPress's "Post" sidebar: status and date, topic, tags, author, featured image, pin. */
export function PostSettings({ draft, set, post, topics, media, now, onPick }: {
  draft: Draft; set: SetFn; post: AdminBlogPost; topics: BlogKeywordRow[]; media: Map<string, AdminMedia>;
  now: number; onPick: (mode: PickerMode) => void;
}) {
  const featured = draft.featured_image_id ? media.get(draft.featured_image_id) : undefined;
  const live = post.status === "published";
  const future = now > 0 && draft.published_at !== "" && new Date(draft.published_at).getTime() > now + 60_000;
  const status =
    post.status === "scheduled" ? `Scheduled for ${fmtLocal(post.published_at)}`
      : live ? `Published ${fmtLocal(post.published_at)}`
        : post.status === "rejected" ? "Rejected" : "Draft";
  const ownTopics = topics.filter((t) => t.kind === post.kind);
  const topicMissing = !ownTopics.some((t) => t.id === draft.keyword_id);

  return (
    <section className={card} aria-labelledby="post-settings-h">
      <h2 id="post-settings-h" className={h2}>Post settings</h2>
      <p className="text-sm"><span className="font-medium">Status:</span> {now ? status : "…"}</p>

      <div className="grid gap-1">
        <label htmlFor="pub-date" className="text-sm font-medium">{live ? "Published on" : "Publish"}</label>
        <div className="flex gap-2">
          <input id="pub-date" type="datetime-local" value={now ? toLocalInput(draft.published_at) : ""}
            onChange={(e) => set("published_at", e.target.value ? new Date(e.target.value).toISOString() : "")}
            className={`${inputCls} min-w-0 flex-1`} />
          {draft.published_at && !live ? (
            <button type="button" onClick={() => set("published_at", "")} className={`${btnSecondary} min-h-11 px-3`}>Clear</button>
          ) : null}
        </div>
        <span className="text-xs text-muted">
          {live
            ? "The date shown on the post. A date in the future takes the post off the site until then."
            : future
              ? "A future time: the post goes live by itself then (press Schedule)."
              : draft.published_at
                ? "The date shown on the post when you publish."
                : "Empty = publish immediately. Pick a future time to schedule the post."}
        </span>
      </div>

      <Field label="Topic" hint="The section the post is listed under on the blog.">
        <select value={draft.keyword_id} onChange={(e) => set("keyword_id", e.target.value)} className={inputCls}>
          {topicMissing ? <option value={draft.keyword_id}>{post.keyword} (no longer a topic)</option> : null}
          {ownTopics.map((t) => (
            <option key={t.id} value={t.id}>{t.keyword}</option>
          ))}
        </select>
      </Field>

      <TagInput label="Tags" values={draft.tags} onChange={(v) => set("tags", v)} max={10}
        placeholder="Type a tag, press Enter" hint="Small labels readers can click to find related posts." />

      <Field label="Author" hint="Shown on the post. Empty = “AI Tools Directory team”.">
        <input value={draft.author_name} onChange={(e) => set("author_name", e.target.value)} maxLength={80}
          placeholder="AI Tools Directory team" className={inputCls} />
      </Field>

      <div className="grid gap-2">
        <p className="text-sm font-medium">Featured image</p>
        {featured ? (
          <>
            <Thumb m={featured} />
            <p className={`text-xs ${featured.alt ? "text-muted" : "text-[#b91c1c]"}`}>
              {featured.alt ? `Alt text: ${featured.alt}` : "No alt text yet: add it in the media library."}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => onPick("featured")} className={`${btnSecondary} min-h-9`}>Replace</button>
              <button type="button" onClick={() => set("featured_image_id", "")} className={`${btnSecondary} min-h-9`}>Remove</button>
            </div>
          </>
        ) : (
          <>
            <button type="button" onClick={() => onPick("featured")} className={`${btnSecondary} justify-self-start`}>Set featured image</button>
            <span className="text-xs text-muted">Without one, the post uses its auto-made cover.</span>
          </>
        )}
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={draft.pinned} onChange={(e) => set("pinned", e.target.checked)} className="mt-1 h-4 w-4 accent-signal" />
        <span>
          <span className="font-medium">Pin to the top of the blog</span>
          <span className="block text-xs text-muted">Shown as the lead story on the blog front page.</span>
        </span>
      </label>
    </section>
  );
}

const TABS = ["SEO", "Readability", "Social", "Advanced"] as const;
type Tab = (typeof TABS)[number];

/** Yoast-style box: SEO, Readability, Social and Advanced tabs. */
export function SeoPanel({ draft, set, post, host, report, readability, media, onPick }: {
  draft: Draft; set: SetFn; post: AdminBlogPost; host: string; report: SeoReport; readability: ReadabilityReport;
  media: Map<string, AdminMedia>; onPick: (mode: PickerMode) => void;
}) {
  const [tab, setTab] = useState<Tab>("SEO");
  const r = RATING[report.rating];
  const rr = RATING[readability.rating];
  const dot = (cls: string) => <span className={`h-2 w-2 rounded-full ${cls}`} aria-hidden />;

  return (
    <section className="card overflow-hidden" aria-labelledby="seo-h">
      <h2 id="seo-h" className="sr-only">Search and sharing</h2>
      <div role="tablist" aria-label="Search and sharing" className="grid grid-cols-4 border-b border-border bg-background text-xs font-medium">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`panel-${t}`}
            onClick={() => setTab(t)}
            className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-1 ${
              tab === t ? "border-signal bg-surface text-foreground" : "border-transparent text-muted hover:text-foreground"
            }`}>
            {t === "SEO" ? dot(r.dot) : t === "Readability" ? dot(rr.dot) : null}
            {t}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="grid gap-4 p-4">
        {tab === "SEO" ? (
          <>
            <AutoSeo draft={draft} set={set} post={post} />
            <SeoTab draft={draft} set={set} host={host} report={report} />
          </>
        ) : null}
        {tab === "Readability" ? (
          <>
            <p className={`text-sm font-semibold ${rr.color}`}>Readability {readability.score}/100 · {rr.label}</p>
            <CheckList checks={readability.checks} />
          </>
        ) : null}
        {tab === "Social" ? <SocialTab draft={draft} set={set} post={post} host={host} report={report} media={media} onPick={onPick} /> : null}
        {tab === "Advanced" ? <AdvancedTab draft={draft} set={set} post={post} host={host} /> : null}
      </div>
    </section>
  );
}

// Everything "Auto SEO" may change, so "Undo" can put it back.
const AUTO_FIELDS = ["focus_keyword", "seo_title", "meta_description", "slug", "related_keywords", "tags",
  "intro", "points", "takeaway", "faq"] as const;
type AutoDone = { notes: string[]; ai: boolean; aiNote: string | null; before: Pick<Draft, (typeof AUTO_FIELDS)[number]> };

/** "Auto SEO": the free AI suggests and our rules check every SEO field for the text in the
 * editor (the same as the robots do for new posts). Nothing is saved until the admin saves. */
function AutoSeo({ draft, set, post }: { draft: Draft; set: SetFn; post: AdminBlogPost }) {
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState<AutoDone | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run() {
    const before = Object.fromEntries(AUTO_FIELDS.map((k) => [k, draft[k]])) as AutoDone["before"];
    setError(null);
    startTransition(async () => {
      const res = await autoSeoBlogPost(post.id, {
        title: draft.title, summary: draft.summary, focus_keyword: draft.focus_keyword,
        related_keywords: draft.related_keywords, tags: draft.tags,
        content: { intro: draft.intro, points: draft.points, takeaway: draft.takeaway, faq: draft.faq },
      });
      const r = res.result;
      if (!r) {
        setError(res.error ?? "Auto SEO did not work. Try again.");
        return;
      }
      set("focus_keyword", r.focus_keyword);
      set("seo_title", r.seo_title);
      set("meta_description", r.meta_description);
      if (r.slug) set("slug", r.slug);
      set("related_keywords", r.related_keywords);
      set("tags", r.tags);
      set("intro", r.content.intro);
      set("points", r.content.points);
      set("takeaway", r.content.takeaway);
      set("faq", r.content.faq);
      setDone({ notes: r.notes, ai: r.ai, aiNote: r.ai_note, before });
    });
  }

  function undo() {
    if (!done) return;
    for (const k of AUTO_FIELDS) set(k, done.before[k] as never);
    setDone(null);
  }

  return (
    <div className="grid gap-3 rounded-sm border border-signal/30 bg-signal-soft/50 p-3">
      <div className="grid gap-1">
        <p className="text-sm font-semibold">Auto SEO</p>
        <p className="text-sm text-muted">
          Fills in the focus keyword, SEO title, meta description, web address, related keywords and tags, and links
          the text to our own tool pages. Check the result, then save.
        </p>
      </div>
      <button type="button" onClick={run} disabled={pending} aria-busy={pending} className={`${btnSecondary} justify-self-start`}>
        {pending ? "Filling in… (up to 30 seconds)" : done ? "Run Auto SEO again" : "Run Auto SEO"}
      </button>
      {error ? <p role="alert" className="text-sm text-[#b91c1c]">{error}</p> : null}
      <div role="status" className="empty:hidden">
        {done ? (
          <div className="grid gap-2 text-sm">
            <p className="font-medium">
              {done.ai ? "Filled in with the free AI and checked by our rules." : "Filled in by our rules."} Not saved yet.
            </p>
            {done.aiNote ? <p className="text-muted">{done.aiNote}</p> : null}
            <ul className="grid gap-1.5">
              {done.notes.map((n) => (
                <li key={n} className="flex gap-2">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-signal" aria-hidden />
                  <span className="min-w-0 break-words">{n}</span>
                </li>
              ))}
            </ul>
            <button type="button" onClick={undo}
              className="min-h-11 cursor-pointer justify-self-start text-sm font-medium text-signal hover:underline">
              Undo Auto SEO
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SeoTab({ draft, set, host, report }: { draft: Draft; set: SetFn; host: string; report: SeoReport }) {
  const r = RATING[report.rating];
  return (
    <>
      <p className={`text-sm font-semibold ${r.color}`}>SEO {report.score}/100 · {r.label}</p>
      <Field label="Focus keyword" hint="The search phrase this post should be found for.">
        <input value={draft.focus_keyword} onChange={(e) => set("focus_keyword", e.target.value)} maxLength={80}
          placeholder="e.g. ai voice generator" className={inputCls} />
      </Field>
      <TagInput label="Related keywords" values={draft.related_keywords} onChange={(v) => set("related_keywords", v)} max={4}
        placeholder="Another phrase, press Enter" hint="Other phrases people search for, e.g. “text to speech”." />
      <Field label="SEO title" aside={<Counter n={report.fullTitle.length} good={[30, 60]} max={70} />}
        hint={<>Empty = the post title. Google adds “{SITE_SUFFIX.replace(" · ", "")}”.</>}>
        <input value={draft.seo_title} onChange={(e) => set("seo_title", e.target.value)} maxLength={120}
          placeholder={draft.title} className={inputCls} />
      </Field>
      <Field label="Meta description" aside={<Counter n={report.description.length} good={[120, 160]} max={200} />}
        hint="Empty = the excerpt. Shown under the title in Google.">
        <textarea value={draft.meta_description} onChange={(e) => set("meta_description", e.target.value)}
          maxLength={320} rows={4} placeholder={draft.summary} className={inputCls} />
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-medium">Google preview</p>
        <div className="rounded-md border border-border bg-white p-3">
          <p className="truncate text-xs text-[#4d5156]">{host} › blog › {draft.slug || "…"}</p>
          <p className="mt-0.5 line-clamp-2 text-lg leading-snug text-[#1a0dab]">
            {report.fullTitle.length > 63 ? `${report.fullTitle.slice(0, 60).trimEnd()}…` : report.fullTitle}
          </p>
          <p className="mt-1 line-clamp-3 text-sm text-[#4d5156]">
            {report.description
              ? report.description.length > 163 ? `${report.description.slice(0, 160).trimEnd()}…` : report.description
              : "Write a meta description to control what Google shows here."}
          </p>
        </div>
      </div>
      <CheckList checks={report.checks} />
    </>
  );
}

function SocialTab({ draft, set, post, host, report, media, onPick }: {
  draft: Draft; set: SetFn; post: AdminBlogPost; host: string; report: SeoReport; media: Map<string, AdminMedia>;
  onPick: (mode: PickerMode) => void;
}) {
  const own = draft.og_image_id ? media.get(draft.og_image_id) : undefined;
  const image = own ?? (draft.featured_image_id ? media.get(draft.featured_image_id) : undefined);
  const title = draft.og_title || draft.seo_title || draft.title;
  const description = draft.og_description || report.description;
  const picture = image ? (
    <Thumb m={image} />
  ) : (
    <div className="aspect-[1.91/1] overflow-hidden rounded-sm">
      <PostCover keyword={post.keyword} date={post.published_at} headlines={draft.points.map((p) => p.heading)} variant="wide"
        label={post.kind === "guide" ? "Guide" : undefined} />
    </div>
  );
  return (
    <>
      <p className="text-sm text-muted">What Facebook, X, LinkedIn, WhatsApp and Slack show when someone shares the post.</p>
      <Field label="Social title" aside={<Counter n={title.length} good={[30, 70]} max={95} />} hint="Empty = the SEO title.">
        <input value={draft.og_title} onChange={(e) => set("og_title", e.target.value)} maxLength={120}
          placeholder={draft.seo_title || draft.title} className={inputCls} />
      </Field>
      <Field label="Social description" aside={<Counter n={description.length} good={[60, 200]} max={300} />} hint="Empty = the meta description.">
        <textarea value={draft.og_description} onChange={(e) => set("og_description", e.target.value)} maxLength={320} rows={3}
          placeholder={report.description} className={inputCls} />
      </Field>
      <div className="grid gap-2">
        <p className="text-sm font-medium">Social image</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onPick("social")} className={`${btnSecondary} min-h-9`}>
            {own ? "Replace" : "Choose a different picture"}
          </button>
          {own ? <button type="button" onClick={() => set("og_image_id", "")} className={`${btnSecondary} min-h-9`}>Use the featured image</button> : null}
        </div>
        <span className="text-xs text-muted">
          {own ? "A picture only for sharing." : image ? "Using the featured image." : "Using the auto-made cover."} Best size: 1200 × 630.
        </span>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-medium">Facebook / LinkedIn preview</p>
        <div className="overflow-hidden rounded-md border border-border bg-[#f0f2f5]">
          {picture}
          <div className="px-3 py-2">
            <p className="text-xs uppercase text-[#65676b]">{host}</p>
            <p className="line-clamp-2 font-semibold leading-snug text-[#050505]">{title}</p>
            <p className="line-clamp-1 text-sm text-[#65676b]">{description}</p>
          </div>
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium">X (Twitter) preview</p>
        <div className="overflow-hidden rounded-2xl border border-[#cfd9de]">
          {picture}
          <div className="px-3 py-2">
            <p className="text-sm text-[#536471]">{host}</p>
            <p className="line-clamp-1 text-sm text-[#0f1419]">{title}</p>
          </div>
        </div>
      </div>
    </>
  );
}

const SCHEMA: { value: SchemaType; label: string }[] = [
  { value: "", label: "" },
  { value: "Article", label: "Article" },
  { value: "BlogPosting", label: "Blog post" },
  { value: "NewsArticle", label: "News article" },
];

function AdvancedTab({ draft, set, post, host }: { draft: Draft; set: SetFn; post: AdminBlogPost; host: string }) {
  const kindDefault = post.kind === "guide" ? "Article" : "News article";
  return (
    <>
      <YesNo label="Allow search engines to show this post in search results?" value={!draft.noindex}
        onChange={(v) => set("noindex", !v)} hint="No = the post stays on the blog but Google is asked not to list it." />
      <YesNo label="Should search engines follow links on this post?" value={!draft.nofollow}
        onChange={(v) => set("nofollow", !v)} hint="Almost always Yes." />
      <Field label="Article type" hint="Tells Google what kind of page this is (schema.org).">
        <select value={draft.schema_type} onChange={(e) => set("schema_type", e.target.value as SchemaType)} className={inputCls}>
          {SCHEMA.map((s) => (
            <option key={s.value} value={s.value}>{s.value ? s.label : `Default (${kindDefault})`}</option>
          ))}
        </select>
      </Field>
      <Field label="Canonical URL" hint={`Only if this post first appeared on another page; Google then credits that page. Empty = ${host}/blog/${draft.slug || "…"}`}>
        <input value={draft.canonical_url} onChange={(e) => set("canonical_url", e.target.value)} maxLength={500}
          placeholder="https://…" inputMode="url" className={inputCls} />
      </Field>
      <Field label="Breadcrumb title" hint="A shorter name for the post in Google’s breadcrumb trail. Empty = the post title.">
        <input value={draft.breadcrumb_title} onChange={(e) => set("breadcrumb_title", e.target.value)} maxLength={120}
          placeholder={draft.title} className={inputCls} />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={draft.cornerstone} onChange={(e) => set("cornerstone", e.target.checked)} className="mt-1 h-4 w-4 accent-signal" />
        <span>
          <span className="font-medium">Cornerstone content</span>
          <span className="block text-xs text-muted">One of your most important posts. The SEO check then asks for a longer, more complete text (900+ words).</span>
        </span>
      </label>
    </>
  );
}

const INDENT = ["", "pl-0", "pl-3", "pl-6", "pl-9", "pl-12", "pl-15"];

/** WordPress's "Document outline": every heading the post page will have, H1 to H6, in order. */
export function HeadingOutline({ outline }: { outline: Outline }) {
  const rating = outline.problems ? "bad" : outline.corrected ? "ok" : "good";
  const r = RATING[rating];
  return (
    <section className={card} aria-labelledby="outline-h">
      <details open={rating !== "good"}>
        <summary className="cursor-pointer">
          <h2 id="outline-h" className={`${h2} inline`}>Heading structure</h2>
        </summary>
        <p className={`mt-3 flex items-start gap-2 text-sm font-medium ${r.color}`}>
          <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${r.dot}`} aria-hidden />
          {outline.problems
            ? `${outline.problems} heading${outline.problems > 1 ? "s need" : " needs"} words.`
            : outline.corrected
              ? `${outline.corrected} heading${outline.corrected > 1 ? "s are" : " is"} moved to another level so none is skipped.`
              : "Clean: one H1 (the title), and no level is skipped."}
        </p>
        <p className="mt-1 text-xs text-muted">
          How the post page will show it. Grey ones are added by the page itself. Set the level of a heading in the text
          with the Heading menu above each text box.
        </p>
        <ul className="mt-3 grid gap-1.5 text-sm">
          {outline.items.map((x, i) => (
            <li key={i} className={INDENT[x.level]}>
              <p className="flex items-baseline gap-2">
                <span className={`font-figures w-6 shrink-0 text-xs font-bold ${x.level === 1 ? "text-signal" : "text-muted"}`}>
                  H{x.level}
                </span>
                <span className={`min-w-0 break-words ${x.auto ? "text-muted" : x.level <= 2 ? "font-medium" : ""}`}>
                  {x.text || <em className="text-muted">(empty)</em>}
                  <span className="sr-only">, from {x.from}</span>
                </span>
              </p>
              {x.problem ? <p className="ml-8 text-xs text-[#b91c1c]">{x.from}: {x.problem}</p> : null}
              {x.note ? <p className="ml-8 text-xs text-[#b45309]">{x.from}: {x.note}</p> : null}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/** Every saved version; one can be loaded back into the editor (like WordPress revisions). */
export function Revisions({ revisions, onLoad, loading, now }: {
  revisions: AdminRevision[]; onLoad: (r: AdminRevision) => void; loading: string | null; now: number;
}) {
  return (
    <section className={card} aria-labelledby="rev-h">
      <details>
        <summary className="cursor-pointer">
          <h2 id="rev-h" className={`${h2} inline`}>Revisions ({revisions.length})</h2>
        </summary>
        {revisions.length ? (
          <ol className="mt-3 grid gap-3">
            {revisions.map((r, i) => (
              <li key={r.id} className="grid gap-1 border-t border-border pt-3 text-sm first:border-0 first:pt-0">
                <p className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{r.note}</span>
                  <span className="text-xs text-muted">{now ? fmtLocal(r.created_at) : ""}</span>
                </p>
                <p className="text-xs text-muted">
                  {r.actor === "robot" ? "by the robot" : `by ${r.actor}`}
                  {r.changed.length ? ` · changed ${[...new Set(r.changed.map((c) => FIELD_LABELS[c] ?? c))].join(", ")}` : ""}
                </p>
                {i > 0 ? (
                  <button type="button" onClick={() => onLoad(r)} disabled={loading !== null}
                    className={`${btnSecondary} min-h-9 justify-self-start`}>
                    {loading === r.id ? "Loading…" : "Load this version"}
                  </button>
                ) : (
                  <span className="text-xs text-signal">The saved version</span>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-muted">A copy is kept every time you save, so you can go back to an earlier version.</p>
        )}
      </details>
    </section>
  );
}
