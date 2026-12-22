export type Candidate = {
  id: string;
  name: string;
  website_url: string;
  status: string;
  source: string | null;
  trust_score: number | null;
  trust_status: string | null;
  robots_allowed: boolean | null;
  found_at: string | null;
  /** When the source listed it (directory sitemap date); newest is processed first. */
  listed_at: string | null;
  /** Same-tool identity: a second find with this key is never listed again. */
  dedupe_key: string | null;
  trust_checked_at: string | null;
  tool_id: string | null;
  raw_text?: string;
  pipeline_status: string | null;
  decision: Decision | null;
  trust_breakdown?: {
    flagged: boolean;
    signals: { name: string; weight: number; score: number | null; detail: string }[];
  } | null;
};

export type Decision = {
  outcome: "publish" | "review" | "reject" | "retry";
  reasons: string[];
  ai_failures?: number;
  automatic: boolean;
  copy_ratio: number;
  trust_score: number | null;
  ai_confidence: number | null;
  model: string | null;
  decided_at: string;
  tool_id?: string;
  /** AI-filled values for the "write the listing yourself" form (nothing is published). */
  draft?: ReviewDraft;
  /** Why the last draft could not be written. */
  draft_error?: { reason: string; at: string };
};

export type ReviewDraft = {
  is_ai_tool: boolean;
  confidence: number;
  name: string;
  tagline: string;
  category: string;
  price_type: string;
  description: string;
  tags: string[];
  copy_ratio: number;
  model: string | null;
  /** Which facts it was written from, e.g. "page title", "search description". */
  from: string[];
  made_at: string;
};

export type ToolDetails = {
  key_features?: { title: string; detail: string }[];
  use_cases?: string[];
  audience?: string[];
  faq?: { question: string; answer: string }[];
  pricing_summary?: string | null;
  source_name?: string | null;
  ai_model?: string | null;
  generated_at?: string | null;
};

export type AdminTool = {
  id: string;
  slug: string | null;
  kind: "tool" | "repo";
  name: string;
  website_url: string;
  category: string | null;
  price_type: string | null;
  tags: string[];
  description: string | null;
  tagline: string | null;
  details: ToolDetails | null;
  status: string;
  trust_score: number | null;
  published_at: string | null;
  updated_at: string | null;
};

export type Paged<T> = { total: number; items: T[] };

export type AdminSettings = {
  pipeline_enabled: boolean;
  auto_publish_enabled: boolean;
  auto_reject_enabled: boolean;
  auto_publish_min_trust: number;
  auto_reject_max_trust: number;
  daily_ai_cap_usd: number;
  monthly_ai_cap_usd: number;
  /** Of the monthly cap, kept for blog posts and guides. */
  blog_ai_reserve_usd: number;
};

export type Overview = {
  candidates_by_pipeline: Record<string, number>;
  candidates_by_status: Record<string, number>;
  candidates_by_trust: Record<string, number>;
  tools_by_status: Record<string, number>;
  needs_review: number;
  ai_cost_today_usd: number;
  ai_cost_month_usd: number;
  settings: AdminSettings;
};

export type SourceRow = {
  id: string;
  key: string;
  name: string;
  type: string;
  trust_level: string;
  schedule_cron: string | null;
  enabled: boolean;
  candidates: number;
  progress: Record<string, number> | null;
  config: { site_name?: string; sitemaps?: string[]; include?: string[]; per_run?: number } | null;
  last_run: {
    status: string;
    found: number;
    new: number;
    started_at: string | null;
    error: string | null;
  } | null;
};

export type PipelineRunRow = {
  output: Record<string, unknown> | null;
  id: string;
  candidate_id: string;
  step: string;
  status: string;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
};

export type CostRow = {
  date: string;
  provider: string;
  calls: number;
  cost_usd: number;
  input_tokens: number;
  output_tokens: number;
};

export type CostsData = {
  days: number;
  total_usd: number;
  items: CostRow[];
  budget: {
    today_usd: number;
    month_usd: number;
    daily_cap_usd: number;
    monthly_cap_usd: number;
    blog_reserve_usd: number;
    listings_status: string | null;
    blog_status: string | null;
    prices: { input_per_m: number; output_per_m: number; embed_per_m: number; model: string };
  };
  month_by_task: { task: string; calls: number; cost_usd: number }[];
};

export type ActivityRow = {
  id: string;
  actor: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  detail: Record<string, unknown> | null;
  created_at: string | null;
};

export type BlogSettings = {
  blog_enabled: boolean;
  blog_auto_publish: boolean;
  blog_posts_per_day: number;
};

export type BlogKind = "news" | "guide";

export type BlogKeywordRow = {
  id: string;
  kind: BlogKind;
  keyword: string;
  enabled: boolean;
  last_run_at: string | null;
  published: number;
};

export type AdminBlogPost = {
  id: string;
  kind: BlogKind;
  slug: string | null;
  title: string | null;
  summary: string | null;
  keyword: string;
  status: "draft" | "scheduled" | "published" | "rejected";
  decision: {
    outcome: string;
    reasons: string[];
    copy_ratio?: number;
    confidence?: number | null;
    model?: string | null;
    decided_at?: string;
    admin_reason?: string;
    /** What the automatic SEO filled in when the robot wrote the post. */
    seo?: string[];
  } | null;
  source_count: number;
  published_at: string | null;
  created_at: string;
  /** When the admin last saved the post in the editor (null: untouched robot draft). */
  edited_at: string | null;
  updated_at: string | null;
  /** SEO: empty seo_title / meta_description fall back to the title / summary. */
  seo_title: string | null;
  meta_description: string | null;
  focus_keyword: string | null;
  content?: import("./types").BlogPost["content"] | null;
  sources?: import("./types").BlogSource[] | null;
  tool_slugs?: string[] | null;
  /** Earlier web addresses; links to them redirect to the current one. */
  old_slugs?: string[];
  /** Everything else WordPress + Yoast give a post (see the editor). */
  related_keywords: string[];
  keyword_id: string | null;
  tags: string[];
  author_name: string | null;
  featured_image_id: string | null;
  image: { id: string; alt: string; width: number; height: number } | null;
  pinned: boolean;
  og_title: string | null;
  og_description: string | null;
  og_image_id: string | null;
  noindex: boolean;
  nofollow: boolean;
  canonical_url: string | null;
  breadcrumb_title: string | null;
  schema_type: "Article" | "BlogPosting" | "NewsArticle" | null;
  cornerstone: boolean;
};

/** A picture in the blog's media library. */
export type AdminMedia = {
  id: string;
  filename: string;
  alt: string;
  mime: string;
  width: number;
  height: number;
  size: number;
  created_at: string;
};

/** One saved version of a post (newest first in lists). */
export type AdminRevision = {
  id: string;
  created_at: string;
  /** "robot" or the admin who saved it. */
  actor: string;
  note: string;
  changed: string[];
};

/** The editor's "Auto SEO" button: suggested SEO fields for the text in the editor (nothing saved). */
export type AutoSeoResult = {
  focus_keyword: string;
  seo_title: string;
  meta_description: string;
  /** null = keep the web address (the post has been live). */
  slug: string | null;
  related_keywords: string[];
  tags: string[];
  /** The text with links to our own tool and category pages added. */
  content: {
    intro: string;
    points: { heading: string; body: string; sources: number[]; tools: string[] }[];
    takeaway: string;
    faq: { question: string; answer: string }[];
  };
  /** Plain-language list of what was filled in. */
  notes: string[];
  /** True when the free AI suggested the fields (false: rules only). */
  ai: boolean;
  /** Why the AI was not used, if it was not. */
  ai_note: string | null;
};
