/** The blog editor's working copy of a post, and how it maps to / from the API. */
import { useSyncExternalStore } from "react";
import type { AdminBlogPost } from "@/lib/admin-types";

export type Point = { heading: string; body: string; sources: number[]; tools: string[] };
export type Question = { question: string; answer: string };
export type SchemaType = "" | "Article" | "BlogPosting" | "NewsArticle";

export type Draft = {
  title: string;
  summary: string;
  slug: string;
  seo_title: string;
  meta_description: string;
  focus_keyword: string;
  related_keywords: string[];
  intro: string;
  points: Point[];
  takeaway: string;
  faq: Question[];
  // post settings
  keyword_id: string;
  tags: string[];
  author_name: string;
  featured_image_id: string;
  pinned: boolean;
  /** ISO time, or "" = publish immediately. Shown in the reader's own time zone. */
  published_at: string;
  // social
  og_title: string;
  og_description: string;
  og_image_id: string;
  // advanced
  noindex: boolean;
  nofollow: boolean;
  canonical_url: string;
  breadcrumb_title: string;
  schema_type: SchemaType;
  cornerstone: boolean;
};

/** The fields a post (or a saved revision of it) has; everything optional for older revisions. */
export type Editable = Partial<{
  title: string | null;
  summary: string | null;
  slug: string | null;
  seo_title: string | null;
  meta_description: string | null;
  focus_keyword: string | null;
  related_keywords: string[] | null;
  content: AdminBlogPost["content"];
  keyword_id: string | null;
  keyword: string;
  tags: string[] | null;
  author_name: string | null;
  featured_image_id: string | null;
  pinned: boolean;
  published_at: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image_id: string | null;
  noindex: boolean;
  nofollow: boolean;
  canonical_url: string | null;
  breadcrumb_title: string | null;
  schema_type: SchemaType | null;
  cornerstone: boolean;
}>;

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export function draftFrom(p: Editable, fallbackKeyword = ""): Draft {
  const c = p.content;
  return {
    title: p.title ?? "",
    summary: p.summary ?? "",
    slug: p.slug ?? slugify(p.title ?? ""),
    seo_title: p.seo_title ?? "",
    meta_description: p.meta_description ?? "",
    focus_keyword: p.focus_keyword ?? p.keyword ?? fallbackKeyword,
    related_keywords: p.related_keywords ?? [],
    intro: c?.intro ?? "",
    points: (c?.points ?? []).map((pt) => ({
      heading: pt.heading ?? "",
      body: pt.body ?? "",
      sources: pt.sources ?? [],
      tools: pt.tools ?? [],
    })),
    takeaway: c?.takeaway ?? "",
    faq: (c?.faq ?? []).map((q) => ({ question: q.question, answer: q.answer })),
    keyword_id: p.keyword_id ?? "",
    tags: p.tags ?? [],
    author_name: p.author_name ?? "",
    featured_image_id: p.featured_image_id ?? "",
    pinned: p.pinned ?? false,
    published_at: p.published_at ?? "",
    og_title: p.og_title ?? "",
    og_description: p.og_description ?? "",
    og_image_id: p.og_image_id ?? "",
    noindex: p.noindex ?? false,
    nofollow: p.nofollow ?? false,
    canonical_url: p.canonical_url ?? "",
    breadcrumb_title: p.breadcrumb_title ?? "",
    schema_type: p.schema_type ?? "",
    cornerstone: p.cornerstone ?? false,
  };
}

/** What the API's PUT /admin/blog/posts/{id} expects. */
export function payload(d: Draft) {
  return {
    title: d.title,
    summary: d.summary,
    slug: d.slug,
    seo_title: d.seo_title,
    meta_description: d.meta_description,
    focus_keyword: d.focus_keyword,
    related_keywords: d.related_keywords,
    content: { intro: d.intro, points: d.points, takeaway: d.takeaway, faq: d.faq },
    keyword_id: d.keyword_id || null,
    tags: d.tags,
    author_name: d.author_name,
    featured_image_id: d.featured_image_id || null,
    pinned: d.pinned,
    published_at: d.published_at || null,
    og_title: d.og_title,
    og_description: d.og_description,
    og_image_id: d.og_image_id || null,
    noindex: d.noindex,
    nofollow: d.nofollow,
    canonical_url: d.canonical_url,
    breadcrumb_title: d.breadcrumb_title,
    schema_type: d.schema_type,
    cornerstone: d.cornerstone,
  };
}

/** Human names of the fields a revision changed. */
export const FIELD_LABELS: Record<string, string> = {
  title: "title", summary: "excerpt", slug: "web address", seo_title: "SEO title",
  meta_description: "meta description", focus_keyword: "focus keyword", related_keywords: "related keywords",
  content: "text", keyword_id: "topic", keyword: "topic", tags: "tags", author_name: "author",
  featured_image_id: "featured image", pinned: "pin", published_at: "date", og_title: "social title",
  og_description: "social description", og_image_id: "social image", noindex: "search visibility",
  nofollow: "link following", canonical_url: "canonical URL", breadcrumb_title: "breadcrumb title",
  schema_type: "article type", cornerstone: "cornerstone",
};

// ---- time, in the reader's own time zone (only after the page has loaded, so the server and
// the browser render the same HTML) -------------------------------------------------------------

const subscribeTick = (cb: () => void) => {
  const t = setInterval(cb, 30_000);
  return () => clearInterval(t);
};

/** The current time, refreshed every 30 s; 0 while the page is rendered on the server. */
export function useNow(): number {
  return useSyncExternalStore(subscribeTick, () => Math.floor(Date.now() / 30_000) * 30_000, () => 0);
}

/** ISO → the value of an <input type="datetime-local"> in local time. */
export function toLocalInput(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function fmtLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
