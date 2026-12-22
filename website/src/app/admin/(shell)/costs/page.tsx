import { Suspense } from "react";
import { adminFetch } from "@/lib/admin-api";
import type { CostsData } from "@/lib/admin-types";
import { Explainer, Empty, Loading, PageHeader, td, th } from "@/components/admin/ui";

export const metadata = { title: "Costs" };

const TASK_NAME: Record<string, string> = {
  listing: "Tool listings",
  embedding: "Duplicate check",
  review_draft: "Review-form drafts",
  blog: "Blog news posts",
  guide: "Buyer's guides",
  blog_seo: "Auto SEO button",
};

const STOPPED: Record<string, string> = {
  daily_cap_reached: "paused until tomorrow (daily cap)",
  monthly_cap_reached: "stopped until next month (monthly cap)",
};

function Meter({ label, spent, cap, note }: { label: string; spent: number; cap: number; note: string }) {
  const share = Math.min(100, (spent / Math.max(cap, 0.0001)) * 100);
  return (
    <section className="border border-border bg-surface p-4">
      <h2 className="text-sm font-medium text-muted">{label}</h2>
      <p className="font-figures mt-1 text-2xl font-semibold tabular-nums">
        ${spent.toFixed(2)} <span className="text-base font-normal text-muted">of ${cap.toFixed(2)}</span>
      </p>
      <div
        className="mt-3 h-2 w-full bg-border"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={cap}
        aria-valuenow={Number(spent.toFixed(4))}
      >
        <div className={`h-2 ${share >= 100 ? "bg-[#b45309]" : "bg-signal"}`} style={{ width: `${share}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">{note}</p>
    </section>
  );
}

async function Body() {
  const data = await adminFetch<CostsData>("/admin/costs?days=30");
  const b = data.budget;
  const status = (s: string | null) => (s ? STOPPED[s] ?? s : "running");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Meter label="This month" spent={b.month_usd} cap={b.monthly_cap_usd}
          note={`$${b.blog_reserve_usd.toFixed(2)} of it is kept for the blog.`} />
        <Meter label="Today" spent={b.today_usd} cap={b.daily_cap_usd} note="Resets at midnight UTC." />
      </div>
      <ul className="mt-4 text-sm">
        <li>Tool listings, review drafts, duplicate check: <strong>{status(b.listings_status)}</strong></li>
        <li>Blog posts, guides, Auto SEO: <strong>{status(b.blog_status)}</strong></li>
      </ul>

      <h2 className="font-display mb-2 mt-8 text-lg font-semibold">This month by job</h2>
      {data.month_by_task.length === 0 ? (
        <p className="text-sm text-muted">No AI use this month yet.</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[24rem] text-left text-sm">
            <caption className="sr-only">AI spend this month by job</caption>
            <thead>
              <tr>
                <th scope="col" className={th}>Job</th>
                <th scope="col" className={`${th} text-right`}>Calls</th>
                <th scope="col" className={`${th} text-right`}>Cost</th>
                <th scope="col" className={`${th} text-right`}>Per call</th>
              </tr>
            </thead>
            <tbody>
              {data.month_by_task.map((r) => (
                <tr key={r.task}>
                  <td className={td}>{TASK_NAME[r.task] ?? r.task}</td>
                  <td className={`${td} text-right tabular-nums`}>{r.calls}</td>
                  <td className={`${td} text-right tabular-nums`}>${r.cost_usd.toFixed(4)}</td>
                  <td className={`${td} text-right tabular-nums`}>${(r.cost_usd / Math.max(r.calls, 1)).toFixed(5)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="font-display mb-2 mt-8 text-lg font-semibold">By day</h2>
      {data.items.length === 0 ? (
        <Empty title="No AI spend recorded">Every model call is logged here with its token use and cost.</Empty>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">
            Last {data.days} days:{" "}
            <strong className="font-figures text-lg font-semibold text-foreground">${data.total_usd.toFixed(2)}</strong>
          </p>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <caption className="sr-only">AI spend by day and provider</caption>
              <thead>
                <tr>
                  <th scope="col" className={th}>Day</th>
                  <th scope="col" className={th}>Provider</th>
                  <th scope="col" className={`${th} text-right`}>Calls</th>
                  <th scope="col" className={`${th} text-right`}>Tokens in / out</th>
                  <th scope="col" className={`${th} text-right`}>Cost</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={`${r.date}-${r.provider}`}>
                    <td className={td}>{r.date}</td>
                    <td className={td}>{r.provider}</td>
                    <td className={`${td} text-right tabular-nums`}>{r.calls}</td>
                    <td className={`${td} text-right tabular-nums`}>{r.input_tokens} / {r.output_tokens}</td>
                    <td className={`${td} text-right tabular-nums`}>${r.cost_usd.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="mt-6 text-xs text-muted">
        Costs are worked out from the tokens each call used, at {b.prices.model} prices: ${b.prices.input_per_m} per
        million tokens in, ${b.prices.output_per_m} out (duplicate check ${b.prices.embed_per_m}). Free models count as
        $0. Google&apos;s bill is the final word; set a budget alert there too.
      </p>
    </>
  );
}

export default function CostsPage() {
  return (
    <>
      <PageHeader title="Costs" sub="AI spend against the monthly and daily caps." />
      <Explainer>
        <p>
          Every AI job (tool listings, review drafts, the duplicate check, blog posts, guides and Auto SEO) checks the
          budget before it runs. When the daily cap is reached, AI work waits until tomorrow; when the monthly cap is
          reached, it waits until next month. Tool listings stop a little earlier so the blog always keeps its share.
          Change the caps in Settings.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body />
      </Suspense>
    </>
  );
}
