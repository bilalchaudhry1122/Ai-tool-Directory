import { SITE_URL } from "./api";
import type { BlogPost } from "./types";

export const TEAM = "AI Tools Directory team";
export const SITE_NAME = "AI Tools Directory";

/** The byline: the author set in the editor, else the site team. */
export const authorOf = (p: BlogPost) => p.author_name || TEAM;

/**
 * schema.org data for a post (Google reads it for rich results): the article itself, with the
 * type, author, publisher, picture and tags chosen in the editor, plus the breadcrumb trail.
 */
export function postJsonLd(p: BlogPost, extra: Record<string, unknown> = {}): string {
  const url = `${SITE_URL}/blog/${p.slug}`;
  const image = p.image ?? p.og_image;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": p.schema_type || (p.kind === "guide" ? "Article" : "NewsArticle"),
        "@id": `${url}#article`,
        headline: p.title,
        description: p.meta_description || p.summary || undefined,
        datePublished: p.published_at ?? undefined,
        dateModified: p.updated_at ?? p.published_at ?? undefined,
        author: p.author_name
          ? { "@type": "Person", name: p.author_name }
          : { "@type": "Organization", name: TEAM, url: SITE_URL },
        publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
        image: image ? [`${SITE_URL}/media/${image.id}`] : undefined,
        mainEntityOfPage: url,
        articleSection: p.keyword,
        keywords: p.tags?.length ? p.tags.join(", ") : undefined,
        ...extra,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Blog", item: `${SITE_URL}/blog` },
          { "@type": "ListItem", position: 2, name: p.keyword, item: `${SITE_URL}/blog?keyword=${encodeURIComponent(p.keyword)}` },
          { "@type": "ListItem", position: 3, name: p.breadcrumb_title || p.title, item: url },
        ],
      },
    ],
  }).replace(/</g, "\\u003c");
}
