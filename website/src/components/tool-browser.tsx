import Link from "next/link";
import { FilterIcon } from "@/components/icons";
import { SearchField } from "@/components/search-field";
import { ApiDown, ToolGrid } from "@/components/tool-card";
import { getStats, getTools } from "@/lib/api";
import { CATEGORIES, catStyle, getCategory, isCategorySlug } from "@/lib/categories";
import { PRICE_FILTERS, PRICE_LABEL } from "@/lib/format";
import type { ListingKind, PriceType } from "@/lib/types";

export const PER_PAGE = 24;

export type RawFilters = Record<string, string | string[] | undefined>;

type Sort = "new" | "name" | "stars";
type Filters = {
  kind: ListingKind;
  q?: string;
  category?: string;
  prices: PriceType[];
  sort: Sort;
  page: number;
};

/** Per-section wording and sorts: AI tools (/tools, /categories/x) vs GitHub repos (/repos). */
const SECTION = {
  tool: { one: "tool", many: "tools", home: "/tools", sorts: ["new", "name"] as Sort[] },
  repo: { one: "repo", many: "repos", home: "/repos", sorts: ["new", "stars", "name"] as Sort[] },
} as const;
const SORT_LABEL: Record<Sort, string> = { new: "Newest", stars: "Most stars", name: "A–Z" };

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function parseFilters(raw: RawFilters, kind: ListingKind = "tool", fixedCategory?: string): Filters {
  const cat = fixedCategory ?? one(raw.category);
  const prices = (one(raw.price) ?? "")
    .split(",")
    .filter((p): p is PriceType => PRICE_FILTERS.includes(p as PriceType));
  const sort = one(raw.sort) as Sort | undefined;
  return {
    kind,
    q: one(raw.q)?.trim().slice(0, 80) || undefined,
    category: cat && isCategorySlug(cat) ? cat : undefined,
    prices: kind === "repo" ? [] : [...new Set(prices)],
    sort: sort && SECTION[kind].sorts.includes(sort) ? sort : "new",
    page: Math.max(1, Math.min(400, Number.parseInt(one(raw.page) ?? "1", 10) || 1)),
  };
}

/** Where a listing lives: tools use /categories/<slug>; repos keep everything on /repos. */
function basePath(f: Pick<Filters, "kind" | "category">): string {
  if (f.kind === "repo") return "/repos";
  return f.category ? `/categories/${f.category}` : "/tools";
}

/** Build a link for the same listing with some filters changed (page resets unless given). */
function hrefFor(f: Filters, change: Partial<Filters>): string {
  const next = { ...f, page: 1, ...change };
  const p = new URLSearchParams();
  if (next.kind === "repo" && next.category) p.set("category", next.category);
  if (next.q) p.set("q", next.q);
  if (next.prices.length) p.set("price", next.prices.join(","));
  if (next.sort !== "new") p.set("sort", next.sort);
  if (next.page > 1) p.set("page", String(next.page));
  const qs = p.toString();
  return qs ? `${basePath(next)}?${qs}` : basePath(next);
}

function togglePrice(f: Filters, p: PriceType): PriceType[] {
  return f.prices.includes(p) ? f.prices.filter((x) => x !== p) : [...f.prices, p];
}

async function Filters({ f }: { f: Filters }) {
  const stats = await getStats(f.kind);
  return (
    <div className="grid gap-7">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Category</p>
        <ul className="grid gap-0.5">
          {[{ slug: undefined, name: "All categories", count: stats.total }, ...CATEGORIES.map((c) => ({
            slug: c.slug as string | undefined,
            name: c.name,
            count: stats.categories[c.slug] ?? 0,
          }))].map((c) => {
            const active = f.category === c.slug;
            return (
              <li key={c.slug ?? "all"}>
                <Link
                  href={hrefFor(f, { category: c.slug })}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-10 items-center justify-between gap-3 rounded-xl px-3 text-sm transition-colors duration-200 ${
                    active ? "bg-signal font-semibold text-white" : "text-foreground hover:bg-signal-soft"
                  }`}
                >
                  <span className="flex items-center gap-2" style={c.slug ? catStyle(c.slug) : undefined}>
                    {c.slug ? (
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${active ? "bg-white" : "cat-dot"}`}
                        aria-hidden
                      />
                    ) : null}
                    {c.name}
                  </span>
                  <span className={`tabular-nums text-xs ${active ? "text-white/85" : "text-muted"}`}>
                    {c.count.toLocaleString("en")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {f.kind === "tool" ? (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Pricing</p>
          <ul className="grid gap-0.5">
            {PRICE_FILTERS.map((p) => {
              const on = f.prices.includes(p);
              return (
                <li key={p}>
                  <Link
                    href={hrefFor(f, { prices: togglePrice(f, p) })}
                    aria-current={on ? "true" : undefined}
                    className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm text-foreground transition-colors duration-200 hover:bg-signal-soft"
                  >
                    <span
                      className={`grid h-4.5 w-4.5 place-items-center rounded border ${
                        on ? "border-signal bg-signal text-white" : "border-muted/60 bg-surface"
                      }`}
                      aria-hidden
                    >
                      {on ? (
                        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3}>
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      ) : null}
                    </span>
                    {PRICE_LABEL[p]}
                    <span className="sr-only">{on ? " (selected, select to remove)" : ""}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export async function ToolBrowser({
  raw,
  kind = "tool",
  fixedCategory,
  side,
}: {
  raw: RawFilters;
  kind?: ListingKind;
  fixedCategory?: string;
  /** Optional narrow column on the right (wide screens) or below the results. */
  side?: React.ReactNode;
}) {
  const f = parseFilters(raw, kind, fixedCategory);
  const words = SECTION[kind];
  const data = await getTools({
    kind,
    q: f.q,
    category: f.category,
    price: f.prices.join(",") || undefined,
    sort: f.sort,
    limit: PER_PAGE,
    offset: (f.page - 1) * PER_PAGE,
  });
  const pages = Math.max(1, Math.ceil(data.total / PER_PAGE));
  const cat = f.category ? getCategory(f.category) : undefined;
  const filtered = Boolean(f.q || f.prices.length || (f.category && !fixedCategory));
  const clearHref = fixedCategory ? `/categories/${fixedCategory}` : words.home;

  return (
    <div className={`grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] ${side ? "xl:grid-cols-[15rem_minmax(0,1fr)_17rem]" : ""}`}>
      <aside className="hidden lg:block">
        <div className="sticky top-24">
          <Filters f={f} />
        </div>
      </aside>

      <div className="min-w-0">
        <SearchField
          initialQuery={f.q ?? ""}
          keep={{
            category: kind === "repo" ? f.category : undefined,
            price: f.prices.join(",") || undefined,
            sort: f.sort !== "new" ? f.sort : undefined,
          }}
          action={basePath(f)}
          placeholder={
            kind === "repo"
              ? cat ? `Search ${cat.name} repos` : "Search GitHub repos"
              : cat ? `Search ${cat.name} tools` : undefined
          }
          className="mb-4"
        />

        <details className="card mb-4 lg:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold">
            <FilterIcon /> Filters{f.prices.length || f.category ? " (on)" : ""}
          </summary>
          <div className="border-t border-border p-4">
            <Filters f={f} />
          </div>
        </details>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted" aria-live="polite">
            <strong className="font-semibold tabular-nums text-foreground">{data.total.toLocaleString("en")}</strong>{" "}
            {data.total === 1 ? words.one : words.many}
            {f.q ? ` matching “${f.q}”` : ""}
            {cat ? ` in ${cat.name}` : ""}
            {filtered ? (
              <>
                {" · "}
                <Link href={clearHref} className="text-signal hover:underline">
                  clear filters
                </Link>
              </>
            ) : null}
          </p>
          <div className="flex items-center gap-1.5 text-sm" role="group" aria-label="Sort">
            <span className="mr-1 text-muted">Sort</span>
            {words.sorts.map((s) => (
              <Link
                key={s}
                href={hrefFor(f, { sort: s })}
                aria-current={f.sort === s ? "true" : undefined}
                className={`rounded-lg border px-3 py-1.5 transition-colors duration-200 ${
                  f.sort === s
                    ? "border-signal bg-signal-soft font-semibold text-signal"
                    : "border-border bg-surface text-muted hover:border-signal hover:text-foreground"
                }`}
              >
                {SORT_LABEL[s]}
              </Link>
            ))}
          </div>
        </div>

        {data.error ? (
          <ApiDown />
        ) : (
          <ToolGrid
            tools={data.items}
            cols={side ? "sm:grid-cols-2" : undefined}
            showNew={f.sort !== "new" || Boolean(f.q)}
            empty={
              <>
                No {words.many} match these filters.{" "}
                <Link href={words.home} className="font-medium text-signal hover:underline">
                  See all {words.many}
                </Link>
              </>
            }
          />
        )}

        {f.q ? (
          <p className="mt-6 text-sm text-muted">
            {kind === "tool" ? "Looking for code? " : "Looking for ready-made apps? "}
            <Link
              href={`${kind === "tool" ? "/repos" : "/tools"}?q=${encodeURIComponent(f.q)}`}
              className="font-medium text-signal hover:underline"
            >
              Search {kind === "tool" ? "GitHub repos" : "AI tools"} for “{f.q}”
            </Link>
          </p>
        ) : null}

        {pages > 1 ? (
          <nav aria-label="Pages" className="mt-8 flex items-center justify-between gap-4 text-sm">
            {f.page > 1 ? (
              <Link href={hrefFor(f, { page: f.page - 1 })} rel="prev" className="card px-4 py-2 font-medium hover:border-signal">
                ← Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="tabular-nums text-muted">
              Page {f.page} of {pages.toLocaleString("en")}
            </span>
            {f.page < pages ? (
              <Link href={hrefFor(f, { page: f.page + 1 })} rel="next" className="card px-4 py-2 font-medium hover:border-signal">
                Next →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </div>

      {side ? (
        <aside aria-label="News and guides" className="min-w-0 lg:col-start-2 xl:col-start-auto">
          <div className="xl:sticky xl:top-24">{side}</div>
        </aside>
      ) : null}
    </div>
  );
}
