import Link from "next/link";
import { Suspense } from "react";
import { adminFetch } from "@/lib/admin-api";
import { getCategory } from "@/lib/categories";
import type { AdminTool, Paged } from "@/lib/admin-types";
import { Explainer, btnSecondary, Empty, fmtDate, inputCls, Loading, PageHeader, Score, Status, td, th } from "@/components/admin/ui";

export const metadata = { title: "Tools" };

type SP = { status?: string; q?: string; offset?: string };
const PAGE = 50;

async function Body({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const offset = Math.max(0, Number(sp.offset) || 0);
  const p = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
  if (sp.status) p.set("status", sp.status);
  if (sp.q) p.set("q", sp.q);
  const data = await adminFetch<Paged<AdminTool>>(`/admin/tools?${p}`);

  const link = (o: number) => {
    const q = new URLSearchParams();
    if (sp.status) q.set("status", sp.status);
    if (sp.q) q.set("q", sp.q);
    if (o > 0) q.set("offset", String(o));
    return `/admin/tools${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <label className="grid gap-1 text-sm font-medium">
          Search
          <input name="q" defaultValue={sp.q} placeholder="Tool name" className={inputCls} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Status
          <select name="status" defaultValue={sp.status ?? ""} className={inputCls}>
            <option value="">Any</option>
            {["published", "needs_review", "rejected", "removed"].map((s) => (
              <option key={s} value={s}>{s.replace("_", " ")}</option>
            ))}
          </select>
        </label>
        <button type="submit" className={btnSecondary}>Apply</button>
      </form>

      {data.items.length === 0 ? (
        <Empty title="No tools yet">
          Tools appear here when you approve a candidate, or when the pipeline publishes one.
        </Empty>
      ) : (
        <>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <caption className="sr-only">Tools</caption>
              <thead>
                <tr>
                  <th scope="col" className={th}>Tool</th>
                  <th scope="col" className={th}>Category</th>
                  <th scope="col" className={th}>Trust</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={th}>Updated</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => (
                  <tr key={t.id} className="hover:bg-signal-soft/30">
                    <td className={`${td} max-w-xs`}>
                      <Link href={`/admin/tools/${t.id}`} className="block truncate font-medium hover:text-signal">
                        {t.name}
                      </Link>
                      <span className="block truncate text-muted">{t.slug}</span>
                    </td>
                    <td className={td}>{getCategory(t.category as never)?.name ?? t.category ?? "—"}</td>
                    <td className={td}><Score value={t.trust_score} /></td>
                    <td className={td}><Status value={t.status} /></td>
                    <td className={`${td} whitespace-nowrap text-muted`}>{fmtDate(t.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted tabular-nums">{offset + 1}–{offset + data.items.length} of {data.total}</span>
            <span className="flex gap-2">
              {offset > 0 ? <Link href={link(Math.max(0, offset - PAGE))} className={btnSecondary}>Previous</Link> : null}
              {offset + PAGE < data.total ? <Link href={link(offset + PAGE)} className={btnSecondary}>Next</Link> : null}
            </span>
          </nav>
        </>
      )}
    </>
  );
}

export default function ToolsPage({ searchParams }: PageProps<"/admin/tools">) {
  return (
    <>
      <PageHeader title="Tools" sub="Published and managed listings." />
      <Explainer>
        <p>
          A <strong>tool</strong> is a finished listing: name, category, description and price. Only tools whose
          status is <strong>Live on site</strong> are visible to visitors. Open a tool to edit it or take it down.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body searchParams={searchParams as Promise<SP>} />
      </Suspense>
    </>
  );
}
