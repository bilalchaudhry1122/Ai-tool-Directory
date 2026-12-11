import { cacheLife, cacheTag } from "next/cache";
import type { BlogPage, BlogPost, ListingKind, PublicStats, ToolCard, ToolFull, ToolPage } from "./types";

/**
 * Server-side reads from the FastAPI public endpoints (published tools only).
 * Each call is cached for a few minutes, so new listings appear without a redeploy.
 * List calls never throw: if the API is down they return an empty result with `error`.
 */

const API = process.env.API_URL ?? "http://localhost:8000";

/** A blog picture straight from the API (server-side only, e.g. for share images). */
export function apiMediaUrl(id: string): string {
  return `${API.replace(/\/$/, "")}/public/media/${encodeURIComponent(id)}`;
}

/** A page never hangs on a stuck API call: after this it shows "temporarily unavailable". */
const TIMEOUT_MS = 15_000;

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return (await res.json()) as T;
}

const EMPTY_STATS: PublicStats = {
  tools: 0,
  repos: 0,
  total: 0,
  free_to_try: 0,
  added_today: 0,
  added_week: 0,
  last_published_at: null,
  categories: {},
};

/** Counts for one section ("tool" pages or "repo" pages); tools/repos totals are always site-wide. */
export async function getStats(kind: ListingKind | "all" = "all"): Promise<PublicStats & { error?: boolean }> {
  "use cache";
  try {
    const data = await get<PublicStats>(`/public/stats?kind=${kind}`);
    cacheLife("minutes");
    return data;
  } catch {
    cacheLife("seconds"); // an API blip must not stick for minutes
    return { ...EMPTY_STATS, error: true };
  }
}

export type ToolQuery = {
  q?: string;
  category?: string;
  price?: string;
  sort?: "new" | "name" | "stars";
  kind?: ListingKind | "all";
  limit?: number;
  offset?: number;
};

export async function getTools(query: ToolQuery = {}): Promise<ToolPage & { error?: boolean }> {
  "use cache";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== "") params.set(k, String(v));
  }
  try {
    const data = await get<ToolPage>(`/public/tools?${params}`);
    cacheLife("minutes");
    return data;
  } catch {
    cacheLife("seconds"); // an API blip must not stick for minutes
    return { total: 0, items: [], error: true };
  }
}

/** The newest few tools in each category (home page category hub). */
export async function getCategorySamples(kind: ListingKind | "all" = "all"): Promise<Record<string, ToolCard[]>> {
  "use cache";
  try {
    const data = await get<Record<string, ToolCard[]>>(`/public/category-samples?n=3&kind=${kind}`);
    cacheLife("minutes");
    return data;
  } catch {
    cacheLife("seconds"); // an API blip must not stick for minutes
    return {};
  }
}

/** Returns null when the tool is not published (→ 404). Throws if the API is unreachable. */
export async function getTool(slug: string): Promise<ToolFull | null> {
  "use cache";
  cacheLife("minutes");
  const res = await fetch(`${API}/public/tools/${encodeURIComponent(slug)}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as ToolFull;
}

type SlugRow = { slug: string; kind: ListingKind; updated_at: string | null };

export async function getSlugs(): Promise<SlugRow[]> {
  "use cache";
  try {
    const data = (await get<{ items: SlugRow[] }>("/public/slugs")).items;
    cacheLife("hours");
    return data;
  } catch {
    cacheLife("seconds"); // an API blip must not stick for hours
    return [];
  }
}

/** Every cached blog read carries this tag; the blog editor expires it so edits show at once. */
export const BLOG_TAG = "blog";

/** Published blog posts, newest first. Never throws (empty list + error flag). */
export async function getPosts(
  query: { keyword?: string; tag?: string; kind?: "news" | "guide" | "all"; limit?: number; offset?: number } = {},
): Promise<
  BlogPage & { error?: boolean }
> {
  "use cache";
  cacheTag(BLOG_TAG);
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== "") params.set(k, String(v));
  }
  try {
    const data = await get<BlogPage>(`/public/blog?${params}`);
    cacheLife("minutes");
    return data;
  } catch {
    cacheLife("seconds"); // an API blip must not stick for minutes
    return { total: 0, keywords: [], items: [], error: true };
  }
}

/** Returns null when the post is not published (→ 404). Throws if the API is unreachable.
 *  An old address of a post is redirected by the API, so the post returned may have a new slug. */
export async function getPost(slug: string): Promise<BlogPost | null> {
  "use cache";
  cacheTag(BLOG_TAG);
  cacheLife("minutes");
  const res = await fetch(`${API}/public/blog/${encodeURIComponent(slug)}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as BlogPost;
}

export const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
