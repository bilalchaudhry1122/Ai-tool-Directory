/**
 * The heading outline of a blog post, exactly as the article page builds it (like WordPress's
 * "Document outline"): the title is the only H1, each section and the fixed parts of the page are
 * H2, each question is H3, and headings written inside the text continue below them (H2–H6).
 * Used by the editor's "Heading structure" box and by the SEO check.
 */
import { paragraphs, textHeadings } from "./rich-text";

export type OutlineItem = {
  level: number;
  text: string;
  /** Where it comes from, for the editor: "Title", "Section 2", "Introduction"… */
  from: string;
  /** Added by the page itself (e.g. "Questions and answers"), not typed by you. */
  auto?: boolean;
  /** Something to fix (e.g. a section without a heading). */
  problem?: string;
  /** The level was changed so no level is skipped. */
  note?: string;
};

export type Outline = { items: OutlineItem[]; problems: number; corrected: number };

export type OutlineInput = {
  kind: "news" | "guide";
  title: string;
  content: {
    intro: string;
    points: { heading: string; body: string }[];
    takeaway: string;
    faq: { question: string; answer: string }[];
  };
  /** Listed tools: a guide shows an "At a glance" table when it has any. */
  toolCount: number;
};

/** Why a heading in the text is shown at another level than written. */
function noteFor(written: number, level: number, base: number): string | undefined {
  if (written === level) return undefined;
  if (written === 1) return `Written as H1. Only the post title is H1, so it is shown as H${level}.`;
  if (written <= base) return `Written as H${written}. Here headings start at H${base + 1}, so it is shown as H${level}.`;
  return `Written as H${written}, shown as H${level} so no level is skipped.`;
}

export function postOutline(p: OutlineInput): Outline {
  const items: OutlineItem[] = [];
  const c = p.content;

  const fromText = (text: string, base: number, from: string) => {
    for (const h of textHeadings(text, base)) {
      const empty = !h.text.trim();
      items.push({
        level: h.level,
        text: h.text,
        from,
        note: noteFor(h.written, h.level, base),
        problem: empty ? "This heading has no words." : undefined,
      });
    }
    // A line of only # marks shows up as "##" on the page.
    const bare = paragraphs(text).flat().filter((l) => /^#{1,6}$/.test(l)).length;
    if (bare) {
      items.push({
        level: base + 1, text: "", from,
        problem: `${bare === 1 ? "A line has" : `${bare} lines have`} only # marks. Add the heading words after them, or remove them.`,
      });
    }
  };

  const title = p.title.trim();
  items.push({ level: 1, text: title, from: "Title", problem: title ? undefined : "The post has no title." });
  fromText(c.intro, 1, "Introduction");
  if (p.kind === "guide" && p.toolCount > 0) items.push({ level: 2, text: "At a glance", from: "Tool table", auto: true });
  c.points.forEach((pt, i) => {
    const heading = pt.heading.trim();
    items.push({
      level: 2, text: heading, from: `Section ${i + 1}`,
      problem: heading ? undefined : "This section has no heading.",
    });
    fromText(pt.body, 2, `Section ${i + 1}`);
  });
  if (c.takeaway.trim()) {
    items.push({ level: 2, text: p.kind === "guide" ? "How to choose" : "What it means for you", from: "Closing box", auto: true });
    fromText(c.takeaway, 2, "Closing box");
  }
  const faq = c.faq.filter((q) => q.question.trim() || q.answer.trim());
  if (faq.length) {
    items.push({ level: 2, text: "Questions and answers", from: "Questions", auto: true });
    faq.forEach((q, i) => {
      const question = q.question.trim();
      items.push({
        level: 3, text: question, from: `Question ${i + 1}`,
        problem: question ? undefined : "This answer has no question.",
      });
      fromText(q.answer, 3, `Answer ${i + 1}`);
    });
  }
  if (p.kind === "news") items.push({ level: 2, text: "Sources", from: "Source list", auto: true });

  return {
    items,
    problems: items.filter((x) => x.problem).length,
    corrected: items.filter((x) => x.note).length,
  };
}
