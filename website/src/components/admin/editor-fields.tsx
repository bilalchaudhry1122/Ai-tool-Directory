"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { textHeadings } from "@/lib/rich-text";
import type { Rating, SeoCheck } from "@/lib/seo-check";
import { btnSecondary, inputCls } from "./ui";

export const RATING: Record<Rating, { label: string; color: string; dot: string }> = {
  good: { label: "Good", color: "text-[#15803d]", dot: "bg-[#15803d]" },
  ok: { label: "OK", color: "text-[#b45309]", dot: "bg-[#d97706]" },
  bad: { label: "Needs work", color: "text-[#b91c1c]", dot: "bg-[#b91c1c]" },
};

export function ScoreBadge({ label, score, rating }: { label: string; score: number; rating: Rating }) {
  const r = RATING[rating];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${r.color}`}>
      <span className={`h-2.5 w-2.5 rounded-full ${r.dot}`} aria-hidden />
      {label} {score} · {r.label}
    </span>
  );
}

export function Counter({ n, good, max }: { n: number; good: [number, number]; max: number }) {
  const color = n >= good[0] && n <= good[1] ? "text-[#15803d]" : n > max || n === 0 ? "text-[#b91c1c]" : "text-[#b45309]";
  return (
    <span className={`text-xs tabular-nums ${color}`}>
      {n} / {good[1]}
    </span>
  );
}

/** Problems / Improvements / Good results, like Yoast. */
export function CheckList({ checks }: { checks: SeoCheck[] }) {
  const good = checks.filter((c) => c.status === "good");
  return (
    <div>
      <CheckGroup title="Problems" checks={checks.filter((c) => c.status === "bad")} />
      <CheckGroup title="Improvements" checks={checks.filter((c) => c.status === "ok")} />
      {good.length ? (
        <details className="mt-1">
          <summary className="cursor-pointer text-sm font-medium text-muted">Good results ({good.length})</summary>
          <CheckGroup title="" checks={good} />
        </details>
      ) : null}
    </div>
  );
}

function CheckGroup({ title, checks }: { title: string; checks: SeoCheck[] }) {
  if (!checks.length) return null;
  return (
    <div className="mb-3">
      {title ? <h3 className="mb-1.5 text-sm font-semibold">{title} ({checks.length})</h3> : null}
      <ul className="grid gap-2">
        {checks.map((c) => (
          <li key={c.id} className="flex gap-2 text-sm">
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${RATING[c.status].dot}`} aria-hidden />
            <span>
              <span className="font-medium">{c.label}</span>
              <span className="sr-only"> ({RATING[c.status].label})</span>
              {c.tip ? <span className="block text-muted">{c.tip}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A labelled one-line field with an optional hint under it. */
export function Field({ label, hint, aside, children }: { label: string; hint?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <label className="grid gap-1">
      <span className="flex items-baseline justify-between gap-2 text-sm font-medium">{label}{aside}</span>
      {children}
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

/** Yes / No choice shown as a select (clear wording beats a bare switch). */
export function YesNo({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <select value={value ? "yes" : "no"} onChange={(e) => onChange(e.target.value === "yes")} className={inputCls}>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </select>
    </Field>
  );
}

/** Small words as removable chips: tags, related keywords. Enter or comma adds one. */
export function TagInput({ label, values, onChange, max, placeholder, hint }: {
  label: string; values: string[]; onChange: (v: string[]) => void; max: number; placeholder?: string; hint?: string;
}) {
  const [text, setText] = useState("");
  const id = useId();
  const add = (raw: string) => {
    const v = raw.replace(/,/g, " ").split(/\s+/).join(" ").trim();
    if (v && values.length < max && !values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v]);
    setText("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(text);
    } else if (e.key === "Backspace" && !text && values.length) {
      onChange(values.slice(0, -1));
    }
  };
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="flex justify-between text-sm font-medium">
        {label} <span className="text-xs font-normal text-muted">{values.length} / {max}</span>
      </label>
      {values.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={label}>
          {values.map((v) => (
            <li key={v} className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-background pl-3 text-xs font-medium">
              {v}
              <button type="button" onClick={() => onChange(values.filter((x) => x !== v))}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted hover:text-[#b91c1c]"
                aria-label={`Remove ${v}`}>×</button>
            </li>
          ))}
        </ul>
      ) : null}
      <input id={id} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onBlur={() => add(text)}
        disabled={values.length >= max} placeholder={values.length >= max ? "Limit reached" : placeholder} className={inputCls} />
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </div>
  );
}

/** Toggle chips (sources a section is based on, tools it shows). */
export function Chips<T extends string | number>({ label, options, selected, onChange }: {
  label: string; options: { value: T; label: string }[]; selected: T[]; onChange: (v: T[]) => void;
}): ReactNode {
  if (!options.length) return null;
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <button key={String(o.value)} type="button" aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((v) => v !== o.value) : [...selected, o.value])}
              className={`min-h-9 cursor-pointer rounded-full border px-3 text-xs font-medium ${
                on ? "border-signal bg-signal-soft text-signal" : "border-border bg-surface text-muted hover:border-signal"
              }`}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Edit = { text: string; start: number; end: number };
const LINE_MARK = /^([-*•]|\d{1,3}[.)]|>|#{1,6})\s+/;
const HEADING_LINE = /^#{1,6}\s+\S/;

/**
 * A text box that grows with its text, with a formatting bar (like WordPress's classic editor):
 * bold, italic, link, heading level, lists, quote and picture. It writes the blog's simple text
 * format, so what you see in the box is exactly what is stored.
 */
export function RichTextArea({ label, hint, value, onChange, rows, max, hideLabel = false, onPickImage, base = 2 }: {
  label: string; hint?: string; value: string; onChange: (v: string) => void; rows: number; max: number;
  hideLabel?: boolean;
  /** Level of the heading this text sits under on the page (1 = title, 2 = section, 3 = question). */
  base?: number;
  /** Opens the media library; it calls back with the chosen picture. */
  onPickImage?: (insert: (pic: { id: string; alt: string }) => void) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const [link, setLink] = useState<{ start: number; end: number; url: string } | null>(null);
  const [linkError, setLinkError] = useState("");
  const [caret, setCaret] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);

  const selection = () => {
    const el = ref.current;
    return { start: el?.selectionStart ?? value.length, end: el?.selectionEnd ?? value.length };
  };
  const commit = (r: Edit) => {
    onChange(r.text.slice(0, max));
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(r.start, r.end);
    });
  };
  const wrap = (mark: string, placeholder: string, sel = selection()) => {
    const inner = value.slice(sel.start, sel.end) || placeholder;
    commit({
      text: value.slice(0, sel.start) + mark + inner + mark + value.slice(sel.end),
      start: sel.start + mark.length,
      end: sel.start + mark.length + inner.length,
    });
  };
  /** The whole lines the selection touches. */
  const lineRange = (start: number, end: number) => {
    const from = value.lastIndexOf("\n", start - 1) + 1;
    let to = value.indexOf("\n", end);
    if (to === -1) to = value.length;
    return { from, to };
  };
  /** Mark each selected line (a list, a quote); pressing again removes the mark. */
  const markLines = (mark: (i: number) => string) => {
    const { start, end } = selection();
    const { from, to } = lineRange(start, end);
    const lines = value.slice(from, to).split("\n");
    const already = lines.every((l, i) => l.startsWith(mark(i)));
    const out = lines.map((l, i) => (already ? l.slice(mark(i).length) : mark(i) + l.replace(LINE_MARK, ""))).join("\n");
    commit({ text: value.slice(0, from) + out + value.slice(to), start: from, end: from + out.length });
  };

  // Heading level of the line the cursor is on, and the deepest level allowed there: one below
  // the heading before it, so the outline never skips a level (H2 → H3 → H4, not H2 → H4).
  const line = lineRange(Math.min(caret, value.length), Math.min(caret, value.length));
  const before = textHeadings(value.slice(0, line.from), base);
  const maxLevel = Math.min(6, (before.length ? before[before.length - 1].level : base) + 1);
  const current = HEADING_LINE.test(value.slice(line.from, line.to).trim())
    ? (textHeadings(value.slice(0, line.to), base).at(-1)?.level ?? 0)
    : 0;
  const levels = Array.from({ length: 6 - base }, (_, i) => base + 1 + i);
  /** Make the selected lines headings of a level (0 = normal text). The cursor goes to the end. */
  const setHeading = (level: number) => {
    const { start, end } = selection();
    const { from, to } = lineRange(start, end);
    const out = value.slice(from, to).split("\n").map((l) => {
      if (!level) return l.replace(/^#{1,6}\s+/, "");
      const words = l.replace(LINE_MARK, "");
      return words.trim() || from === to ? `${"#".repeat(level)} ${words}` : l;
    }).join("\n");
    const pos = from + out.length;
    commit({ text: value.slice(0, from) + out + value.slice(to), start: pos, end: pos });
  };
  /** A block of its own (a picture): blank lines around it. */
  const insertBlock = (block: string, at: number) => {
    const before = value.slice(0, at).replace(/\s+$/, "");
    const after = value.slice(at).replace(/^\s+/, "");
    const text = `${before}${before ? "\n\n" : ""}${block}${after ? "\n\n" : ""}${after}`;
    const pos = (before ? before.length + 2 : 0) + block.length;
    commit({ text, start: pos, end: pos });
  };

  const openLink = () => {
    const sel = selection();
    setLinkError("");
    setLink({ ...sel, url: "" });
  };
  const addLink = () => {
    if (!link) return;
    const url = link.url.trim();
    if (!/^\/(?!\/)\S*$/.test(url) && !/^https?:\/\/\S+$/i.test(url)) {
      setLinkError("Use an address on this site (starting with /) or a full one starting with https://");
      return;
    }
    const inner = value.slice(link.start, link.end) || "link text";
    const md = `[${inner}](${url})`;
    commit({ text: value.slice(0, link.start) + md + value.slice(link.end), start: link.start + 1, end: link.start + 1 + inner.length });
    setLink(null);
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    // Ctrl + Alt + 2…6 = heading level, Ctrl + Alt + 0 = normal text (AltGr typing is left alone).
    if (e.altKey && !e.getModifierState("AltGraph") && /^Digit[0-6]$/.test(e.code)) {
      const n = Number(e.code.slice(5));
      if (n === 0) { e.preventDefault(); setHeading(0); }
      else if (n > base) { e.preventDefault(); setHeading(Math.min(n, maxLevel)); }
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "b") { e.preventDefault(); wrap("**", "bold text"); }
    else if (k === "i") { e.preventDefault(); wrap("*", "italic text"); }
    else if (k === "k") { e.preventDefault(); openLink(); }
  };

  const tool = "inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-sm px-2 text-xs font-medium text-muted transition-colors duration-150 hover:bg-background hover:text-foreground";
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-medium"}>{label}</label>
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
      <div className="rounded-sm border border-border bg-surface focus-within:border-signal">
        <div role="toolbar" aria-label={`Formatting for ${label}`} className="flex flex-wrap items-center gap-0.5 border-b border-border px-1 py-0.5">
          <button type="button" className={`${tool} font-bold`} onClick={() => wrap("**", "bold text")} title="Bold (Ctrl+B)" aria-label="Bold">B</button>
          <button type="button" className={`${tool} italic`} onClick={() => wrap("*", "italic text")} title="Italic (Ctrl+I)" aria-label="Italic">I</button>
          <button type="button" className={tool} onClick={openLink} title="Link (Ctrl+K)">Link</button>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden />
          <label className="sr-only" htmlFor={`${id}-level`}>Heading level</label>
          <select id={`${id}-level`} value={current} onChange={(e) => setHeading(Number(e.target.value))}
            title="Heading level of this line (Ctrl + Alt + 2…6, Ctrl + Alt + 0 for normal text)"
            className="min-h-9 w-30 cursor-pointer rounded-sm bg-transparent px-1.5 text-xs font-medium text-muted hover:bg-background hover:text-foreground">
            <option value={0}>Normal text</option>
            {levels.map((n) => (
              <option key={n} value={n} disabled={n > maxLevel && n !== current}>
                Heading {n}{n > maxLevel && n !== current ? ` (needs an H${n - 1} above)` : ""}
              </option>
            ))}
          </select>
          <button type="button" className={tool} onClick={() => markLines(() => "- ")} title="Bulleted list">• List</button>
          <button type="button" className={tool} onClick={() => markLines((i) => `${i + 1}. `)} title="Numbered list">1. List</button>
          <button type="button" className={tool} onClick={() => markLines(() => "> ")} title="Quote">Quote</button>
          {onPickImage ? (
            <button type="button" className={tool} title="Add a picture"
              onClick={() => {
                const at = selection().end;
                onPickImage((pic) => insertBlock(`![${pic.alt.replace(/[\[\]]/g, "")}](/media/${pic.id})`, at));
              }}>
              Picture
            </button>
          ) : null}
        </div>
        {link ? (
          <div className="grid gap-1 border-b border-border bg-background px-2 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`${id}-url`}>Link address</label>
              <input id={`${id}-url`} autoFocus value={link.url} placeholder="/tools/tool-name or https://…"
                onChange={(e) => setLink({ ...link, url: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); addLink(); }
                  if (e.key === "Escape") setLink(null);
                }}
                className={`${inputCls} min-w-48 flex-1 py-1.5 text-sm`} />
              <button type="button" onClick={addLink} className={`${btnSecondary} min-h-9`}>Add link</button>
              <button type="button" onClick={() => setLink(null)} className={`${btnSecondary} min-h-9`}>Cancel</button>
            </div>
            {linkError ? <p role="alert" className="text-xs text-[#b91c1c]">{linkError}</p> : null}
          </div>
        ) : null}
        <textarea id={id} ref={ref} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKey}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          rows={rows} maxLength={max}
          className="block w-full resize-y rounded-b-sm bg-transparent px-3 py-2 text-base leading-relaxed text-foreground outline-none placeholder:text-muted/70" />
      </div>
    </div>
  );
}
