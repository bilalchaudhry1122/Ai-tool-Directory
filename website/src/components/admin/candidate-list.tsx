import Link from "next/link";
import { adminFetch } from "@/lib/admin-api";
import type { Candidate, Paged } from "@/lib/admin-types";
import { Empty, fmtDate, hostOf, Score, Status, td, th, btnSecondary, inputCls } from "./ui";

export type CandidateFilters = {
  status?: string;
  trust_status?: string;
  source?: string;
  q?: string;
  offset?: number;
};

const PAGE = 50;

export async function CandidateList({
  filters,
  basePath,
  showFilters = true,
  empty,
}: {
  filters: CandidateFilters;
  basePath: string;
  showFilters?: boolean;
  empty: { title: string; body: string };
}) {
  const params = new URLSearchParams({ limit: String(PAGE), offset: String(filters.offset ?? 0) });
  for (const k of ["status", "trust_status", "source", "q"] as const) {
    if (filters[k]) params.set(k, filters[k]!);
  }
  const data = await adminFetch<Paged<Candidate>>(`/admin/candidates?${params}`);
  const offset = filters.offset ?? 0;

  const link = (nextOffset: number) => {
    const p = new URLSearchParams();
    for (const k of ["status", "trust_status", "source", "q"] as const) {
      if (filters[k]) p.set(k, filters[k]!);
    }
    if (nextOffset > 0) p.set("offset", String(nextOffset));
    const qs = p.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <>
      {showFilters ? (
        <form method="get" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_auto_auto_auto_auto] sm:items-end">
          <label className="col-span-2 grid gap-1 text-sm font-medium sm:col-span-1">
            Search
            <input name="q" defaultValue={filters.q} placeholder="Name or URL" className={inputCls} />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Status
            <select name="status" defaultValue={filters.status ?? ""} className={inputCls}>
              <option value="">Any</option>
              {["candidate", "needs_review", "published", "rejected"].map((s) => (
                <option key={s} value={s}>
                  {s.replace("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Trust
            <select name="trust_status" defaultValue={filters.trust_status ?? ""} className={inputCls}>
              <option value="">Any</option>
              {["pass", "grey", "fail", "manual", "unchecked"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Source
            <select name="source" defaultValue={filters.source ?? ""} className={inputCls}>
              <option value="">Any</option>
              <option value="hackernews">Hacker News</option>
              <option value="github">GitHub</option>
              <option value="site:futurepedia.io">Futurepedia</option>
              <option value="site:aikendra.com">AI Kendra</option>
            </select>
          </label>
          <button type="submit" className={`${btnSecondary} col-span-2 sm:col-span-1`}>
            Apply
          </button>
        </form>
      ) : null}

      {data.items.length === 0 ? (
        <Empty title={empty.title}>{empty.body}</Empty>
      ) : (
        <>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <caption className="sr-only">Candidates</caption>
              <thead>
                <tr>
                  <th scope="col" className={th}>Candidate</th>
                  <th scope="col" className={th}>Source</th>
                  <th scope="col" className={th}>Trust</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={th}>Found</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className="hover:bg-signal-soft/30">
                    <td className={`${td} max-w-xs`}>
                      <Link
                        href={`/admin/candidates/${c.id}`}
                        className="block truncate font-medium hover:text-signal"
                      >
                        {c.name}
                      </Link>
                      <span className="block truncate text-muted">{hostOf(c.website_url)}</span>
                    </td>
                    <td className={td}>{c.source ?? "—"}</td>
                    <td className={td}>
                      <span className="mr-2">
                        <Score value={c.trust_score} />
                      </span>
                      <Status value={c.trust_status} />
                    </td>
                    <td className={`${td} max-w-[16rem]`}>
                      <Status value={c.status} />
                      {c.decision?.reasons?.[0] ? (
                        <span className="mt-1 block text-xs text-muted">{c.decision.reasons[0]}</span>
                      ) : null}
                    </td>
                    <td className={`${td} whitespace-nowrap text-muted`}>{fmtDate(c.found_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted tabular-nums">
              {offset + 1}–{offset + data.items.length} of {data.total}
            </span>
            <span className="flex gap-2">
              {offset > 0 ? (
                <Link href={link(Math.max(0, offset - PAGE))} className={btnSecondary}>
                  Previous
                </Link>
              ) : null}
              {offset + PAGE < data.total ? (
                <Link href={link(offset + PAGE)} className={btnSecondary}>
                  Next
                </Link>
              ) : null}
            </span>
          </nav>
        </>
      )}
    </>
  );
}
