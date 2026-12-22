import type { MetadataRoute } from "next";
import { postPath } from "@/components/blog-card";
import { getPosts, getSlugs, getStats, SITE_URL } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import { listingPath } from "@/lib/format";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [slugs, news, guides, stats] = await Promise.all([
    getSlugs(),
    getPosts({ kind: "news", limit: 500 }),
    getPosts({ kind: "guide", limit: 500 }),
    getStats("all"),
  ]);
  // Real change dates only: the newest listing for the list pages, the newest post for the blog.
  const listed = stats.last_published_at ?? undefined;
  const posted = [...news.items, ...guides.items]
    .map((p) => p.published_at)
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1);
  return [
    { url: `${SITE_URL}/`, lastModified: listed, changeFrequency: "hourly", priority: 1 },
    { url: `${SITE_URL}/tools`, lastModified: listed, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/repos`, lastModified: listed, changeFrequency: "hourly", priority: 0.8 },
    { url: `${SITE_URL}/blog`, lastModified: posted, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/gitex-global-2026`, changeFrequency: "monthly", priority: 0.6 },
    // posts hidden from search engines in the editor (Advanced) are left out
    ...[...news.items, ...guides.items].filter((p) => !p.noindex).map((p) => ({
      url: `${SITE_URL}${postPath(p)}`,
      lastModified: p.published_at ?? undefined,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...CATEGORIES.map((c) => ({
      url: `${SITE_URL}/categories/${c.slug}`,
      lastModified: listed,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...slugs.map((s) => ({
      url: `${SITE_URL}${listingPath(s)}`,
      lastModified: s.updated_at ?? undefined,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
