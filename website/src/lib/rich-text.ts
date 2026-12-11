/**
 * The small text format used in blog posts (written by the robot, edited in the blog editor):
 *   - a blank line starts a new paragraph, a single line break stays a line break
 *   - **bold**, *italic*
 *   - [link text](/tools/some-tool) for our own pages, [text](https://…) for other websites
 *   - ## to ###### Heading      a heading, level 2 to 6 (a line of its own). Levels are kept in
 *                               order on the page: never two steps down at once, never above the
 *                               heading the text sits under (see `blocks`)
 *   - "- item" lines           a bulleted list
 *   - "1. item" lines          a numbered list
 *   - "> text" lines           a quote
 *   - ![alt text](/media/<id>) a picture uploaded in the editor (a line of its own);
 *     ![alt text](/media/<id> "Caption") adds a caption under it
 * Nothing else is interpreted, and no HTML is ever passed through, so edited text is always safe.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "link"; text: string; href: string; internal: boolean };

export type Block =
  | { type: "p"; lines: string[] }
  /** `level` is what the page shows; `written` is the number of # the writer used. */
  | { type: "heading"; level: number; written: number; text: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "quote"; lines: string[] }
  | { type: "img"; alt: string; id: string; caption: string };

const TOKEN = /\*\*([^*\n]+)\*\*|\*([^*\s][^*\n]*?)\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const HEADING = /^(#{1,6})\s+(.+)$/;
const BULLET = /^[-*•]\s+(.+)$/;
const NUMBERED = /^\d{1,3}[.)]\s+(.+)$/;
const QUOTE = /^>\s?(.*)$/;
const IMAGE =
  /^!\[([^\]\n]*)\]\(\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\s+"([^"\n]*)")?\)$/i;

/** Our own pages ("/…", not "//…") or http(s) addresses; anything else is shown as plain text. */
export function safeHref(href: string): { href: string; internal: boolean } | null {
  if (href.startsWith("/") && !href.startsWith("//")) return { href, internal: true };
  if (/^https?:\/\/[^\s]+$/i.test(href)) return { href, internal: false };
  return null;
}

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ type: "text", text: line.slice(last, at) });
    if (m[1] !== undefined) {
      out.push({ type: "bold", text: m[1] });
    } else if (m[2] !== undefined) {
      out.push({ type: "italic", text: m[2] });
    } else {
      const link = safeHref(m[4]);
      out.push(link ? { type: "link", text: m[3], ...link } : { type: "text", text: m[0] });
    }
    last = at + m[0].length;
  }
  if (last < line.length) out.push({ type: "text", text: line.slice(last) });
  return out;
}

/** Paragraphs, each a list of lines. */
export function paragraphs(text: string): string[][] {
  return (text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((p) => p.length > 0);
}

/**
 * The text as blocks: paragraphs, headings, lists, quotes and pictures.
 * `base` is the level of the heading the text sits under (1 = the post title, 2 = a section).
 * Heading levels are corrected so the page outline stays clean: the first heading is at most one
 * level below `base`, each next one at most one level below the one before, none at or above `base`.
 */
export function blocks(text: string, base = 2): Block[] {
  const out: Block[] = [];
  let prev = base;
  for (const para of paragraphs(text)) {
    let lines: string[] = [];
    const flush = () => {
      if (lines.length) out.push({ type: "p", lines });
      lines = [];
    };
    for (let i = 0; i < para.length; i++) {
      const line = para[i];
      const heading = HEADING.exec(line);
      const image = IMAGE.exec(line);
      if (heading) {
        flush();
        const written = heading[1].length;
        const level = Math.min(6, Math.max(base + 1, Math.min(written, prev + 1)));
        prev = level;
        out.push({ type: "heading", level, written, text: heading[2].trim() });
      } else if (image) {
        flush();
        out.push({ type: "img", alt: image[1].trim(), id: image[2].toLowerCase(), caption: (image[3] ?? "").trim() });
      } else if (BULLET.test(line) || NUMBERED.test(line) || QUOTE.test(line)) {
        flush();
        const re = BULLET.test(line) ? BULLET : NUMBERED.test(line) ? NUMBERED : QUOTE;
        const items: string[] = [];
        for (; i < para.length && re.test(para[i]); i++) items.push((re.exec(para[i])?.[1] ?? "").trim());
        i--; // the for loop steps past the last list line
        if (re === QUOTE) out.push({ type: "quote", lines: items.filter(Boolean) });
        else out.push({ type: re === BULLET ? "ul" : "ol", items });
      } else {
        lines.push(line);
      }
    }
    flush();
  }
  return out;
}

const inlineText = (line: string) => parseInline(line).map((t) => t.text).join("");

/** Lines of reading text in each block (pictures have none). */
function blockLines(b: Block): string[] {
  switch (b.type) {
    case "p":
    case "quote":
      return b.lines;
    case "heading":
      return [b.text];
    case "ul":
    case "ol":
      return b.items;
    default:
      return [];
  }
}

/** The words a reader sees (formatting marks and link addresses removed). */
export function plainText(text: string): string {
  return blocks(text).flatMap(blockLines).map(inlineText).join(" ");
}

/** The running text of each paragraph-like block (paragraphs, quotes, list items as one), for length checks. */
export function paragraphTexts(text: string): string[] {
  return blocks(text)
    .filter((b) => b.type !== "heading" && b.type !== "img")
    .map((b) => blockLines(b).map(inlineText).join(" "));
}

/** Headings written inside the text, with the level the page shows them at. */
export function textHeadings(text: string, base = 2): { level: number; written: number; text: string }[] {
  return blocks(text, base).flatMap((b) => (b.type === "heading" ? [{ level: b.level, written: b.written, text: inlineText(b.text) }] : []));
}

/** The words of the headings written inside the text. */
export function subheadings(text: string): string[] {
  return textHeadings(text).map((h) => h.text);
}

/** Every link written in the text. */
export function textLinks(text: string): { href: string; internal: boolean }[] {
  return blocks(text)
    .flatMap(blockLines)
    .flatMap((line) => parseInline(line))
    .flatMap((t) => (t.type === "link" ? [{ href: t.href, internal: t.internal }] : []));
}

/** Every picture placed in the text. */
export function textImages(text: string): { alt: string; id: string }[] {
  return blocks(text).flatMap((b) => (b.type === "img" ? [{ alt: b.alt, id: b.id }] : []));
}
