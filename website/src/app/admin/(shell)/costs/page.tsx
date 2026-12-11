import { Suspense } from "react";
import { adminFetch } from "@/lib/admin-api";
import type { CostRow } from "@/lib/admin-types";
import { Explainer, Empty, Loading, PageHeader, td, th } from "@/components/admin/ui";

export const metadata = { title: "Costs" };

async function Body() {
  const data = await adminFetch<{ days: number; total_usd: number; items: CostRow[] }>("/admin/costs?days=30");
  if (data.items.length === 0) {
    return <Empty title="No AI spend recorded">Every model call is logged here with its token use and cost.</Empty>;
  }
  return (
    <>
      <p className="mb-4 text-sm text-muted">
        Last {data.days} days:{" "}
        <strong className="font-figures text-lg font-semibold text-foreground">
          ${data.total_usd.toFixed(2)}
        </strong>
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
  );
}

export default function CostsPage() {
  return (
    <>
      <PageHeader title="Costs" sub="AI model spend, grouped by day and provider." />
      <Explainer>
        <p>
          Every time the AI is used it costs a small amount of money. This page lists the cost per day and per AI
          provider so there are no surprises. You can set a daily limit in Settings.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body />
      </Suspense>
    </>
  );
}
