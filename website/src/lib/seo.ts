import type { Metadata } from "next";
import { SITE_URL } from "@/lib/api";
import { SITE_NAME } from "@/lib/post-schema";

/** The title template in app/layout.tsx adds " · AI Tools Directory" (21 characters). */
const SUFFIX = ` · ${SITE_NAME}`;
/** The site's default link preview (app/opengraph-image.tsx); listings and posts have their own. */
const SHARE_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "AI Tools Directory: find the right AI tool, checked and explained",
};
/** Search results cut titles at about 60 characters. */
const MAX_TITLE = 60;

/**
 * A page title that fits: the site name is added only when there is room for it,
 * so long titles are not cut off mid-word in search results.
 */
export function fitTitle(title: string): Metadata["title"] {
  return title.length + SUFFIX.length > MAX_TITLE ? { absolute: title } : title;
}

/** A meta description from longer text: whole words, at most `max` characters. */
export function clip(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[\s,;:.–—-]+$/, "")}…`;
}

/**
 * Title, description, canonical address and share tags for one page.
 * `openGraph` and `twitter` replace the layout's whole object (Next merges shallowly),
 * so every page that calls this gets complete share tags of its own.
 */
export function pageMeta({
  title,
  description,
  path,
  type = "website",
  ownImage = false,
}: {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  /** The route has its own opengraph-image file; an image set here would replace it. */
  ownImage?: boolean;
}): Metadata {
  // Leave the key out entirely for a route's own image: even `images: undefined` hides it.
  const images = ownImage ? {} : { images: [SHARE_IMAGE] };
  return {
    title: fitTitle(title),
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: `${SITE_URL}${path}`, siteName: SITE_NAME, locale: "en_US", type, ...images },
    twitter: { card: "summary_large_image", title, description, ...images },
  };
}

/**
 * The canonical address of a list page. Page 2 and later of the plain list keep `?page=N`,
 * so the tools listed there can be found. Searches, filters and sort orders point to the
 * plain list instead, so they do not compete with it in search results.
 */
export function pagedPath(path: string, query: Record<string, string | string[] | undefined>): string {
  const filtered = Object.entries(query).some(([k, v]) => k !== "page" && v !== undefined && v !== "");
  const raw = query.page;
  const n = Number.parseInt(Array.isArray(raw) ? raw[0] : (raw ?? ""), 10);
  return !filtered && Number.isFinite(n) && n > 1 ? `${path}?page=${n}` : path;
}

/** JSON for a <script type="application/ld+json">, safe to put inside HTML. */
export function ldJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
