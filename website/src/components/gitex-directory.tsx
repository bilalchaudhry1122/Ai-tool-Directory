"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { SearchIcon } from "@/components/icons";
import type { GitexCompany } from "@/lib/gitex";

type Focus = "all" | "ai" | "automation" | "both";

const FOCUS_LABEL: Record<Exclude<Focus, "all">, string> = { ai: "AI", automation: "Automation", both: "Both" };

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
const letterOf = (name: string) => {
  const c = fold(name).charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
};

const matches = (c: GitexCompany, f: Focus) =>
  f === "all" || (f === "both" ? c.focus.length > 1 : c.focus.includes(f));

/** The GITEX Global 2026 AI and automation exhibitors: search, filter by focus and country, A–Z. */
export function GitexDirectory({ companies }: { companies: GitexCompany[] }) {
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<Focus>("all");
  const [country, setCountry] = useState("");
  const q = fold(useDeferredValue(query).trim());

  const index = useMemo(
    () => companies.map((c) => ({ c, text: fold([c.name, c.country, ...c.sectors, host(c.website)].join(" ")) })),
    [companies],
  );
  const countries = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of companies) if (matches(c, focus)) n.set(c.country, (n.get(c.country) ?? 0) + 1);
    return [...n].sort((a, b) => a[0].localeCompare(b[0]));
  }, [companies, focus]);
  const counts = useMemo(
    () => ({
      all: companies.length,
      ai: companies.filter((c) => matches(c, "ai")).length,
      automation: companies.filter((c) => matches(c, "automation")).length,
      both: companies.filter((c) => matches(c, "both")).length,
    }),
    [companies],
  );

  const shown = index
    .filter(({ c, text }) => matches(c, focus) && (!country || c.country === country) && (!q || text.includes(q)))
    .map(({ c }) => c);
  const groups: { letter: string; items: GitexCompany[] }[] = [];
  for (const c of shown) {
    const letter = letterOf(c.name);
    if (groups.at(-1)?.letter !== letter) groups.push({ letter, items: [] });
    groups[groups.length - 1].items.push(c);
  }
  const filtered = Boolean(q || country || focus !== "all");
  const clear = () => {
    setQuery("");
    setFocus("all");
    setCountry("");
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_16rem] md:items-center">
        <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface p-1.5 focus-within:border-signal" role="search">
          <label className="sr-only" htmlFor="gitex-q">Search companies</label>
          <SearchIcon className="ml-2.5 h-5 w-5 shrink-0 text-muted" />
          <input
            id="gitex-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Company, country or field, e.g. robotics"
            autoComplete="off"
            maxLength={80}
            className="min-h-11 w-full flex-1 bg-transparent px-1 text-foreground outline-none placeholder:text-muted/80"
          />
        </div>
        <div>
          <label className="sr-only" htmlFor="gitex-country">Country</label>
          <select
            id="gitex-country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="min-h-14 w-full cursor-pointer rounded-2xl border border-border bg-surface px-4 text-sm text-foreground focus:border-signal focus:outline-none"
          >
            <option value="">All countries ({countries.length})</option>
            {countries.map(([name, n]) => (
              <option key={name} value={name}>{name} ({n})</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-sm" role="group" aria-label="Show">
          {(["all", "ai", "automation", "both"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={focus === f}
              onClick={() => {
                setFocus(f);
                setCountry("");
              }}
              className={`min-h-10 cursor-pointer rounded-lg border px-3 transition-colors duration-200 ${
                focus === f
                  ? "border-signal bg-signal-soft font-semibold text-signal"
                  : "border-border bg-surface text-muted hover:border-signal hover:text-foreground"
              }`}
            >
              {f === "all" ? "All" : f === "both" ? "AI and automation" : FOCUS_LABEL[f]}{" "}
              <span className="tabular-nums">({counts[f]})</span>
            </button>
          ))}
        </div>
        <p className="text-sm text-muted" aria-live="polite">
          <strong className="font-semibold tabular-nums text-foreground">{shown.length}</strong>{" "}
          {shown.length === 1 ? "company" : "companies"}
          {filtered ? (
            <>
              {" · "}
              <button type="button" onClick={clear} className="cursor-pointer font-medium text-signal hover:underline">
                Clear filters
              </button>
            </>
          ) : null}
        </p>
      </div>

      {groups.length ? (
        <div className="card overflow-hidden">
          {groups.map((g) => (
            <section key={g.letter} aria-labelledby={`gitex-${g.letter}`}>
              <h3
                id={`gitex-${g.letter}`}
                className="font-display border-b border-border bg-background px-4 py-1.5 text-sm font-semibold text-muted md:px-5"
              >
                {g.letter === "#" ? "0–9" : g.letter}
              </h3>
              <ul className="divide-y divide-border">
                {g.items.map((c) => (
                  <Row key={c.name} c={c} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="card p-8 text-center">
          <p className="font-medium">No company matches.</p>
          <button type="button" onClick={clear} className="mt-2 cursor-pointer text-sm font-medium text-signal hover:underline">
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

function Row({ c }: { c: GitexCompany }) {
  // Styles live in globals.css (.gx-*): this row repeats 473 times.
  return (
    <li className="gx-row">
      <div className="min-w-0">
        <p className="gx-head">
          <span className="gx-name">{c.name}</span>
          {c.focus.map((f) => (
            <span key={f} className={`gx-badge gx-${f}`}>{FOCUS_LABEL[f as "ai" | "automation"]}</span>
          ))}
        </p>
        {c.sectors.length ? <p className="gx-sub">{c.sectors.slice(0, 3).join(" · ")}</p> : null}
      </div>
      <p className="gx-place">
        {c.country}
        {c.stands.length ? <small>Stand {c.stands.join(" and ")}</small> : null}
      </p>
      <p className="gx-links">
        {c.website ? (
          <a href={c.website} target="_blank" rel="noopener noreferrer nofollow">
            {host(c.website)}
            <span aria-hidden>↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : null}
      </p>
    </li>
  );
}
