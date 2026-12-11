/**
 * SEO checklist for a blog post (like WordPress's Yoast): runs in the editor as you type and on the
 * admin post list. Advice only; it never blocks publishing.
 */
import { postOutline } from "./post-outline";
import { plainText, subheadings, textImages, textLinks } from "./rich-text";

export const SITE_SUFFIX = " · AI Tools Directory"; // added to every page title (app/layout.tsx)

export type SeoInput = {
  kind: "news" | "guide";
  title: string;
  /** Empty = the post title is used. */
  seoTitle: string;
  /** Empty = the summary is used. */
  metaDescription: string;
  summary: string;
  slug: string;
  focusKeyword: string;
  /** Extra search phrases (Yoast "related keyphrases"). */
  relatedKeywords?: string[];
  content: {
    intro: string;
    points: { heading: string; body: string; sources?: number[]; tools?: string[] }[];
    takeaway: string;
    faq: { question: string; answer: string }[];
  };
  sourceCount: number;
  /** Listed tools the post links to (tool cards / "Tools to try"). */
  toolCount: number;
  /** Alt text of the featured image; null = no featured image (the auto-made cover is used). */
  featuredAlt?: string | null;
  /** Hidden from search engines (Advanced). */
  noindex?: boolean;
  /** Cornerstone content: the most important posts; held to a higher standard. */
  cornerstone?: boolean;
  /** Focus keywords of the other posts, to warn when two posts compete for the same search. */
  otherKeyphrases?: { title: string; keyword: string }[];
};

export type Rating = "good" | "ok" | "bad";
export type SeoCheck = { id: string; label: string; status: Rating; tip?: string };
export type SeoReport = {
  score: number;
  rating: Rating;
  checks: SeoCheck[];
  words: number;
  /** What Google shows as the title (with the site name). */
  fullTitle: string;
  /** What Google shows under the title. */
  description: string;
};

const norm = (s: string) =>
  ` ${s.toLowerCase().replace(/[’'`]/g, "").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** The focus keyword appears as whole words in the text. */
export function hasKeyword(text: string, keyword: string): boolean {
  const k = norm(keyword).trim();
  return k.length > 0 && norm(text).includes(` ${k} `);
}

function countKeyword(text: string, keyword: string): number {
  const k = ` ${norm(keyword).trim()} `;
  if (k.trim() === "") return 0;
  const t = norm(text);
  let n = 0;
  for (let i = t.indexOf(k); i !== -1; i = t.indexOf(k, i + k.length - 1)) n++;
  return n;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const POINTS: Record<Rating, number> = { good: 2, ok: 1, bad: 0 };

/** Score 0–100 from a list of checks (good = 2, ok = 1, problem = 0). */
export function scoreOf(checks: SeoCheck[]): { score: number; rating: Rating } {
  const score = checks.length
    ? Math.round((100 * checks.reduce((s, x) => s + POINTS[x.status], 0)) / (2 * checks.length))
    : 0;
  return { score, rating: score >= 80 ? "good" : score >= 50 ? "ok" : "bad" };
}

/** Every piece of reading text in the post (raw, with formatting marks). */
export function bodyParts(c: SeoInput["content"]): string[] {
  return [c.intro, ...c.points.map((x) => x.body), c.takeaway, ...c.faq.map((q) => q.answer)];
}

export function seoReport(p: SeoInput): SeoReport {
  const c = p.content;
  const bodyRaw = bodyParts(c);
  const body = bodyRaw.map(plainText).join(" ");
  const wordCount = words(body);
  const seoTitle = (p.seoTitle || p.title).trim();
  const fullTitle = `${seoTitle}${SITE_SUFFIX}`;
  const description = (p.metaDescription || p.summary || "").trim();
  const kw = p.focusKeyword.trim();
  const checks: SeoCheck[] = [];
  const add = (id: string, label: string, status: Rating, tip?: string) =>
    checks.push({ id, label, status, ...(status !== "good" && tip ? { tip } : {}) });
  const images = [
    ...(p.featuredAlt != null ? [p.featuredAlt] : []),
    ...bodyRaw.flatMap(textImages).map((i) => i.alt),
  ];

  if (p.noindex) {
    add("noindex", "Search engines are told not to show this post", "bad",
      "Turn on “Allow search engines to show this post” under Advanced, unless you really want it hidden.");
  }

  // ---- focus keyword -------------------------------------------------------------------
  if (!kw) {
    add("kw", "Focus keyword", "bad", "Add the search phrase people would type to find this post, e.g. \"ai voice generator\".");
  } else {
    const inSeoTitle = hasKeyword(seoTitle, kw);
    const atStart = norm(seoTitle).startsWith(norm(kw).trimEnd());
    add("kw-title", "Focus keyword in the SEO title", inSeoTitle ? (atStart ? "good" : "ok") : "bad",
      inSeoTitle ? "The keyword is in the SEO title; moving it to the start works best."
        : "Put the focus keyword in the SEO title, ideally at the start.");
    if (p.seoTitle && p.seoTitle !== p.title) {
      add("kw-h1", "Focus keyword in the post title", hasKeyword(p.title, kw) ? "good" : "ok",
        "The headline readers see should also contain the focus keyword.");
    }
    add("kw-desc", "Focus keyword in the meta description", hasKeyword(description, kw) ? "good" : "bad",
      "Use the focus keyword once in the meta description; Google shows it in bold.");
    const kwParts = norm(kw).trim().split(" ");
    const slugParts = p.slug.split("-");
    const inSlug = kwParts.filter((w) => slugParts.includes(w)).length;
    add("kw-slug", "Focus keyword in the web address", inSlug === kwParts.length ? "good" : inSlug > 0 ? "ok" : "bad",
      `Use the focus keyword in the address, e.g. /blog/${kwParts.join("-")}-…`);
    add("kw-intro", "Focus keyword in the introduction", hasKeyword(plainText(c.intro), kw) ? "good" : "bad",
      "Mention the focus keyword in the first paragraph so readers and Google know the topic at once.");
    const headings = [...c.points.map((x) => x.heading), ...c.faq.map((q) => q.question), ...bodyRaw.flatMap(subheadings)];
    add("kw-heading", "Focus keyword in a section heading", headings.some((h) => hasKeyword(h, kw)) ? "good" : "ok",
      "Use the focus keyword (or close words) in at least one section heading.");
    const n = countKeyword(body, kw);
    const density = wordCount ? (n * 100) / wordCount : 0; // uses per 100 words
    add("kw-density", `Focus keyword used ${n} times (${density.toFixed(1)}%)`,
      density === 0 ? "bad" : density > 3 ? "bad" : density < 0.5 ? "ok" : "good",
      density > 3
        ? "The keyword is repeated too often; it reads as spam. Use other words in places."
        : "Use the focus keyword a few more times in the text (about 1 in every 100–200 words).");
    if (images.length) {
      add("kw-alt", "Focus keyword in a picture's alt text", images.some((a) => hasKeyword(a, kw)) ? "good" : "ok",
        "Describe at least one picture with words that include the focus keyword (alt text).");
    }
    const twin = (p.otherKeyphrases ?? []).find((o) => norm(o.keyword) === norm(kw));
    add("kw-unique", "Focus keyword not used by another post", twin ? "ok" : "good",
      twin ? `“${twin.title}” already uses this focus keyword. Choose a different one so the two posts don’t compete in Google.` : undefined);
  }
  const related = (p.relatedKeywords ?? []).map((r) => r.trim()).filter(Boolean);
  if (related.length) {
    const used = related.filter((r) => hasKeyword(body, r) || hasKeyword(seoTitle, r));
    add("related", `Related keywords used: ${used.length} of ${related.length}`,
      used.length === related.length ? "good" : used.length ? "ok" : "bad",
      `Work these into the text: ${related.filter((r) => !used.includes(r)).join(", ")}.`);
  }

  // ---- title and description -----------------------------------------------------------------
  const tl = fullTitle.length;
  add("title-len", `SEO title length: ${tl} characters`, tl >= 30 && tl <= 60 ? "good" : tl <= 70 ? "ok" : "bad",
    tl < 30 ? "The title is short; add a few useful words." : "Google cuts titles after about 60 characters; shorten it.");
  const dl = description.length;
  add("desc-len", dl ? `Meta description length: ${dl} characters` : "Meta description",
    dl >= 120 && dl <= 160 ? "good" : dl >= 70 && dl <= 200 ? "ok" : "bad",
    dl === 0 ? "Write a meta description: the 1–2 sentences Google shows under the title."
      : dl < 120 ? "A bit short: aim for 120–160 characters so Google shows a full sentence."
        : "Google cuts descriptions after about 160 characters; shorten it.");

  // ---- content -----------------------------------------------------------------------------------
  const need = p.cornerstone ? 900 : 600;
  add("length", `Text length: ${wordCount} words`, wordCount >= need ? "good" : wordCount >= need / 2 ? "ok" : "bad",
    p.cornerstone ? "Cornerstone posts should be thorough: aim for at least 900 words."
      : "Longer, useful posts rank better. Aim for at least 600 words.");
  const sections = c.points.filter((x) => x.heading.trim()).length;
  add("headings", `Section headings: ${sections}`, sections >= 2 ? "good" : sections === 1 ? "ok" : "bad",
    "Split the post into sections with clear headings.");
  const outline = postOutline(p);
  add("outline", "Heading structure (H1 to H6)", outline.problems ? "bad" : outline.corrected ? "ok" : "good",
    outline.problems
      ? "Some headings are empty. See “Heading structure” in the sidebar."
      : `${outline.corrected} heading${outline.corrected > 1 ? "s are" : " is"} shown at another level than written, so no level is skipped. Use the Heading menu to set ${outline.corrected > 1 ? "them" : "it"} to the level shown in “Heading structure”.`);

  const links = bodyRaw.flatMap(textLinks);
  const internal = links.filter((l) => l.internal).length + p.toolCount;
  add("internal", `Links to our own pages: ${internal}`, internal >= 2 ? "good" : internal === 1 ? "ok" : "bad",
    "Link to related tool pages or posts, e.g. [ElevenLabs](/tools/elevenlabs).");
  const external = links.filter((l) => !l.internal).length + (p.kind === "news" ? p.sourceCount : 0);
  if (p.kind === "news") {
    add("external", `Links to sources: ${external}`, external >= 2 ? "good" : external === 1 ? "ok" : "bad",
      "News should link to the original reporting.");
  }
  add("images", images.length ? `Pictures: ${images.length}` : "Pictures", images.length ? "good" : "ok",
    "Add a featured image (Post settings) or a picture in the text; posts with pictures get more clicks.");
  if (images.length) {
    const missing = images.filter((a) => !a.trim()).length;
    add("alt", "Every picture has alt text", missing ? "bad" : "good",
      `${missing} picture${missing > 1 ? "s have" : " has"} no alt text. Describe each picture for people who cannot see it (and for Google).`);
  }
  add("faq", `Questions and answers: ${c.faq.length}`, c.faq.length >= 2 ? "good" : "ok",
    "Add 2–4 common questions; they can show up under \"People also ask\" in Google.");
  add("slug-len", "Web address length", p.slug.length > 0 && p.slug.length <= 60 ? "good" : "ok",
    "Shorter web addresses are easier to read and share (under 60 characters).");

  return { ...scoreOf(checks), checks, words: wordCount, fullTitle, description };
}

/** The checker's input from a post as the admin API returns it. */
export function seoInputFromPost(p: {
  kind: "news" | "guide";
  title: string | null;
  seo_title: string | null;
  meta_description: string | null;
  summary: string | null;
  slug: string | null;
  focus_keyword: string | null;
  related_keywords?: string[] | null;
  keyword: string;
  content?: SeoInput["content"] | null;
  sources?: unknown[] | null;
  tool_slugs?: string[] | null;
  image?: { alt: string } | null;
  noindex?: boolean;
  cornerstone?: boolean;
}): SeoInput {
  return {
    kind: p.kind,
    title: p.title ?? "",
    seoTitle: p.seo_title ?? "",
    metaDescription: p.meta_description ?? "",
    summary: p.summary ?? "",
    slug: p.slug ?? "",
    focusKeyword: p.focus_keyword ?? p.keyword,
    relatedKeywords: p.related_keywords ?? [],
    content: {
      intro: p.content?.intro ?? "",
      points: p.content?.points ?? [],
      takeaway: p.content?.takeaway ?? "",
      faq: p.content?.faq ?? [],
    },
    sourceCount: p.sources?.length ?? 0,
    toolCount: p.tool_slugs?.length ?? 0,
    featuredAlt: p.image ? p.image.alt : null,
    noindex: p.noindex,
    cornerstone: p.cornerstone,
  };
}
