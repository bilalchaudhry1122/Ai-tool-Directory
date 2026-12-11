export type CategorySlug =
  | "image-generation"
  | "coding"
  | "writing"
  | "video"
  | "audio"
  | "marketing"
  | "finance"
  | "productivity"
  | "chatbots"
  | "other";

export type TrustLevel = "low" | "medium" | "high" | "unchecked";

export type PriceType = "free" | "freemium" | "paid" | "open-source" | "unknown";

/** "repo" = a GitHub repository (own section at /repos); everything else is a "tool". */
export type ListingKind = "tool" | "repo";

/** Public GitHub facts for a repo, kept fresh by the weekly re-check. */
export type RepoFacts = {
  full_name: string | null;
  owner: string | null;
  avatar_url: string | null;
  stars: number;
  forks: number;
  language: string | null;
  license: string | null;
  pushed_at: string | null;
  archived: boolean;
  topics?: string[];
  created_at?: string | null;
};

/** A published tool as it appears in lists (GET /public/tools). */
export type ToolCard = {
  kind: ListingKind;
  repo: RepoFacts | null;
  slug: string;
  name: string;
  tagline: string | null;
  category: CategorySlug;
  price_type: PriceType | null;
  tags: string[];
  trust: TrustLevel;
  published_at: string | null;
  /** When the tool was listed on the web (source date); newest-first order uses it. */
  listed_at: string | null;
  website_url: string;
  /** From the tool's own website (https only); may be missing or fail to load. */
  logo_url: string | null;
  image_url: string | null;
};

/** Full listing (GET /public/tools/{slug}). */
export type ToolFull = ToolCard & {
  description: string;
  trust_score: number | null;
  updated_at: string | null;
  key_features: { title: string; detail: string }[];
  use_cases: string[];
  audience: string[];
  faq: { question: string; answer: string }[];
  pricing_summary: string | null;
  source_name: string | null;
  alternatives: ToolCard[];
  /** The website checks behind the trust score (empty for very old listings). */
  trust_signals?: TrustSignal[];
  /** Trust score needed to be published automatically (admin Settings). */
  publish_bar?: number | null;
};

/** One trust check: score 0–1, or null when it did not run (`skipped` says why). */
export type TrustSignal = {
  name: "https" | "reachable" | "content" | "domain_age" | "github_repo" | "safe_browsing" | string;
  score: number | null;
  /** domain_age: the address's age in days when it was checked. */
  days?: number;
  /** github_repo: stars when it was checked. */
  stars?: number;
  skipped?: "robots" | "not_configured" | "unknown";
};

export type PublicStats = {
  /** Site-wide counts of live tools and live GitHub repos. */
  tools: number;
  repos: number;
  /** Counts below are for the section asked for (kind), or the whole site. */
  total: number;
  free_to_try: number;
  added_today: number;
  added_week: number;
  last_published_at: string | null;
  categories: Record<string, number>;
};

export type ToolPage = { total: number; items: ToolCard[] };

/** Blog news roundup in a list (GET /public/blog). */
/** A picture uploaded in the blog editor; shown from /media/<id>. */
export type MediaRef = { id: string; alt: string; width: number; height: number };

export type BlogCard = {
  slug: string;
  /** Featured image chosen in the editor (none = the auto-made cover). */
  image?: MediaRef | null;
  tags?: string[];
  /** Pinned ("sticky"): lead story of the blog front page. */
  pinned?: boolean;
  /** Hidden from search engines (editor > Advanced): left out of the sitemap. */
  noindex?: boolean;
  /** news: news roundup. guide: guide from our own listings. Both live on /blog. */
  kind?: "news" | "guide";
  /** Listed tools the post links to (a guide's "tools compared"). */
  tool_count?: number;
  title: string;
  summary: string | null;
  keyword: string;
  published_at: string | null;
  reading_minutes: number;
  source_count: number;
  /** Point headings, for "In this roundup" previews (older API: missing). */
  headlines?: string[];
  /** Sites the post draws on, e.g. "huggingface.co". */
  sites?: string[];
  /** Each news point as a headline: its number (#point-n on the post page) and first source's site. */
  stories?: BlogStory[];
};

export type BlogStory = { n: number; heading: string; site: string };

export type BlogSource = { n: number; title: string; url: string; site: string; published_at: string };

/** News points cite `sources` (numbers); guide sections name `tools` (listing slugs). */
export type BlogPoint = { heading: string; body: string; sources?: number[]; tools?: string[] };

/** Full post (GET /public/blog/{slug}). Every link comes from `sources`. */
export type BlogPost = BlogCard & {
  updated_at: string | null;
  /** Set in the blog editor; empty = use the title / summary. */
  seo_title?: string | null;
  meta_description?: string | null;
  /** When a person last saved the post in the editor (null: as the robot wrote it). */
  edited_at?: string | null;
  /** Shown as the byline; null = the site team. */
  author_name?: string | null;
  /** Social sharing; empty = SEO title / meta description / featured image. */
  og_title?: string | null;
  og_description?: string | null;
  og_image?: MediaRef | null;
  nofollow?: boolean;
  /** Another address that is the original of this post (rare). */
  canonical_url?: string | null;
  breadcrumb_title?: string | null;
  /** schema.org type; null = NewsArticle for news, Article for guides. */
  schema_type?: "Article" | "BlogPosting" | "NewsArticle" | null;
  /** Pictures used inside the text, by id (for their size). */
  media?: Record<string, MediaRef>;
  content: {
    intro: string;
    points: BlogPoint[];
    takeaway: string;
    faq: { question: string; answer: string }[];
  };
  sources: BlogSource[];
  tools: ToolCard[];
  more: BlogCard[];
};

export type BlogPage = { total: number; keywords: string[]; items: BlogCard[] };
