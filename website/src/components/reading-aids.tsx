"use client";

import { useEffect, useId, useRef, useState } from "react";

/** One entry of a post's contents: the section's element id, its heading, its number ("01" or ""). */
export type TocItem = { id: string; label: string; n: string };

const HEADER = 64; // the site header (sticky, h-16)
const BAR = 48; // this reading bar

/** The section being read: the last one whose top has passed under the header and bar. */
function useActiveSection(ids: string[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  const key = ids.join("|");
  useEffect(() => {
    const list = key.split("|").filter(Boolean);
    let frame = 0;
    const update = () => {
      frame = 0;
      let current: string | null = null;
      for (const id of list) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= HEADER + BAR + 24) current = id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [key]);
  return active;
}

function TocLinks({ items, active, onPick }: { items: TocItem[]; active: string | null; onPick?: () => void }) {
  return (
    <ol className="grid gap-1 text-sm">
      {items.map((item) => {
        const on = item.id === active;
        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={onPick}
              aria-current={on ? "location" : undefined}
              className={`flex min-h-9 gap-2.5 rounded-lg border-l-2 px-2 py-1.5 leading-snug transition-colors duration-200 hover:bg-background hover:text-(--cat) ${
                on ? "border-(--cat) bg-background font-semibold text-(--cat)" : "border-transparent text-foreground"
              }`}
            >
              <span className="cat-text font-figures w-5 shrink-0 font-semibold">{item.n}</span>
              <span>{item.label}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

/** The contents box beside the article (large screens), marking the section being read. */
export function SideToc({ items, title }: { items: TocItem[]; title: string }) {
  const active = useActiveSection(items.map((i) => i.id));
  const id = useId();
  return (
    <nav aria-labelledby={id} className="card hidden p-5 lg:block">
      <p id={id} className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{title}</p>
      <div className="mt-3">
        <TocLinks items={items} active={active} />
      </div>
    </nav>
  );
}

/**
 * A slim bar under the site header once the reader is in the article: the post's title, the
 * minutes left, a progress line, and (on phones and tablets, where there is no side box) the
 * contents as a menu, so any section is one tap away.
 */
export function ReadingBar({ title, minutes, items, articleId }: {
  title: string;
  minutes: number;
  items: TocItem[];
  articleId: string;
}) {
  const [shown, setShown] = useState(false);
  const [progress, setProgress] = useState(0);
  const [open, setOpen] = useState(false);
  const active = useActiveSection(items.map((i) => i.id));
  const menuId = useId();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = document.getElementById(articleId);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - (window.innerHeight - HEADER - BAR);
      const read = HEADER + BAR - r.top;
      setShown(r.top < HEADER + BAR && r.bottom > HEADER + BAR);
      setProgress(span > 0 ? Math.min(1, Math.max(0, read / span)) : 1);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [articleId]);

  // The menu closes when the bar hides, on Escape, and on a click outside it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  const menuOpen = open && shown;

  const left = Math.max(0, Math.ceil(minutes * (1 - progress)));
  const status = progress >= 0.98 ? "Finished" : left <= 1 ? "Under a minute left" : `${left} min left`;

  return (
    <div
      ref={panel}
      inert={!shown}
      className={`fixed inset-x-0 top-16 z-30 border-b border-border bg-surface/95 backdrop-blur-md transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none ${
        shown ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
      }`}
    >
      <div className="page-pad mx-auto flex h-12 max-w-[66rem] items-center gap-3">
        <span className="cat-dot h-2 w-2 shrink-0 rounded-full" aria-hidden />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{title}</p>
        <p className="shrink-0 text-xs tabular-nums text-muted" aria-live="off">{status}</p>
        {items.length ? (
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors duration-200 hover:border-(--cat) hover:text-(--cat) lg:hidden"
          >
            Contents
            <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 transition-transform duration-200 ${menuOpen ? "rotate-180" : ""}`} aria-hidden>
              <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : null}
      </div>
      <div className="h-[3px] bg-border/60" aria-hidden>
        <div className="h-full origin-left bg-(--cat)" style={{ transform: `scaleX(${progress})` }} />
      </div>
      {menuOpen ? (
        <div id={menuId} className="border-t border-border bg-surface lg:hidden">
          <nav aria-label="Contents" className="page-pad mx-auto max-h-[60dvh] max-w-[66rem] overflow-y-auto py-3">
            <TocLinks items={items} active={active} onPick={() => setOpen(false)} />
          </nav>
        </div>
      ) : null}
    </div>
  );
}
