import type { CategorySlug } from "./types";

export type Category = {
  slug: CategorySlug;
  name: string;
  blurb: string;
  /** Category colour: a 700-level tone, readable as text on white (WCAG AA). */
  color: string;
};

export const CATEGORIES: Category[] = [
  {
    slug: "image-generation",
    name: "Image Generation",
    blurb: "Editors, avatars, and generative image tools",
    color: "#a21caf",
  },
  {
    slug: "coding",
    name: "Coding",
    blurb: "Assistants, review, and IDE copilots",
    color: "#4338ca",
  },
  {
    slug: "writing",
    name: "Writing",
    blurb: "Copy, docs, grammar, and long-form",
    color: "#a16207",
  },
  {
    slug: "video",
    name: "Video",
    blurb: "Generation, editing, and captions",
    color: "#be123c",
  },
  {
    slug: "audio",
    name: "Audio",
    blurb: "Voice, music, and transcription",
    color: "#6d28d9",
  },
  {
    slug: "marketing",
    name: "Marketing",
    blurb: "Ads, SEO, social, and growth",
    color: "#c2410c",
  },
  {
    slug: "finance",
    name: "Finance",
    blurb: "Accounting, research, and invoicing",
    color: "#047857",
  },
  {
    slug: "productivity",
    name: "Productivity",
    blurb: "Agents, automation, and notes",
    color: "#0f766e",
  },
  {
    slug: "chatbots",
    name: "Chatbots & Assistants",
    blurb: "General chat and support bots",
    color: "#0369a1",
  },
  {
    slug: "other",
    name: "Other",
    blurb: "When nothing else fits",
    color: "#475569",
  },
];

export function getCategory(slug: string): Category | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

export function isCategorySlug(value: string): value is CategorySlug {
  return CATEGORIES.some((c) => c.slug === value);
}

/** Sets `--cat` to the category's colour, for the `.cat-*` and `.lift` styles. */
export function catStyle(slug: string | null | undefined): React.CSSProperties {
  const c = slug ? getCategory(slug) : undefined;
  return { "--cat": c?.color ?? "#0f766e" } as React.CSSProperties;
}

/** Word stems that tie a blog topic to a category, so "AI video" shares Video's colour. */
const TOPIC_STEMS: [RegExp, CategorySlug][] = [
  [/\b(video|film|animat)/i, "video"],
  [/\b(cod|program|develop|ide\b)/i, "coding"],
  [/\b(image|photo|art\b|design|avatar)/i, "image-generation"],
  [/\b(audio|voice|music|speech|podcast)/i, "audio"],
  [/\b(writ|copy|text|content)/i, "writing"],
  [/\b(market|seo\b|ads?\b|social)/i, "marketing"],
  [/\b(financ|money|trading|invest|account)/i, "finance"],
  [/\b(chat|assistant|bot)/i, "chatbots"],
  [/\b(agent|automat|productiv|workflow)/i, "productivity"],
];

/** A stable colour for a blog topic: its matching category's, else one picked from the name. */
export function topicColor(keyword: string): string {
  const hit = TOPIC_STEMS.find(([re]) => re.test(keyword));
  if (hit) return getCategory(hit[1])?.color ?? "#0f766e";
  const palette = CATEGORIES.filter((c) => c.slug !== "other");
  let h = 0;
  for (const ch of keyword.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[h % palette.length].color;
}

/** Sets `--cat` to the topic's colour (see `topicColor`). */
export function topicStyle(keyword: string): React.CSSProperties {
  return { "--cat": topicColor(keyword) } as React.CSSProperties;
}
