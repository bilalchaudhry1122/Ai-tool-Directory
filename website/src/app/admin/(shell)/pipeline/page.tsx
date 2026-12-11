import Link from "next/link";
import { Suspense } from "react";
import { adminFetch } from "@/lib/admin-api";
import type { PipelineRunRow } from "@/lib/admin-types";
import { btnSecondary, Explainer, Empty, fmtDate, Loading, PageHeader, Status, td, th } from "@/components/admin/ui";
import { runPipelineNow } from "../../actions";

export const metadata = { title: "Pipeline" };

const STEP: Record<string, string> = {
  fetch: "Read website",
  generate: "AI wrote listing",
  decide: "Decision",
};

function summary(r: PipelineRunRow): string {
  const o = (r.output ?? {}) as Record<string, unknown>;
  if (r.step === "fetch") return o.chars ? `${o.chars} characters${o.cached ? " (from cache)" : ""}` : "";
  if (r.step === "generate") {
    const l = (o.listing ?? {}) as { name?: string; category?: string };
    return `${l.name ?? ""} · ${l.category ?? ""} · ${o.tokens_in ?? 0}+${o.tokens_out ?? 0} tokens · $${Number(o.cost_usd ?? 0).toFixed(5)}`;
  }
  if (r.step === "decide") {
    const reasons = (o.reasons as string[] | undefined) ?? [];
    return `${String(o.outcome ?? "")}: ${reasons[0] ?? ""}`;
  }
  return "";
}

async function Body() {
  const { items } = await adminFetch<{ items: PipelineRunRow[] }>("/admin/pipeline-runs?limit=100");
  if (items.length === 0) {
    return (
      <Empty title="No pipeline runs yet">
        Nothing has been processed yet. Check that the pipeline is switched on in Settings and the worker is running,
        or press “Process 10 now”.
      </Empty>
    );
  }
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <caption className="sr-only">Pipeline runs</caption>
        <thead>
          <tr>
            <th scope="col" className={th}>Step</th>
            <th scope="col" className={th}>Candidate</th>
            <th scope="col" className={th}>Status</th>
            <th scope="col" className={th}>Result</th>
            <th scope="col" className={th}>When</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id}>
              <td className={td}>{STEP[r.step] ?? r.step}</td>
              <td className={td}>
                <Link href={`/admin/candidates/${r.candidate_id}`} className="text-signal">
                  Open
                </Link>
              </td>
              <td className={td}>
                <Status value={r.status} />
                {r.error ? <span className="block text-[#b91c1c]">{r.error}</span> : null}
              </td>
              <td className={`${td} max-w-md text-muted`}>{summary(r)}</td>
              <td className={`${td} whitespace-nowrap text-muted`}>{fmtDate(r.started_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PipelinePage() {
  return (
    <>
      <PageHeader title="Pipeline" sub="Each step the AI listing pipeline has taken on a candidate.">
        <form action={runPipelineNow}>
          <button type="submit" className={btnSecondary}>Process 10 now</button>
        </form>
      </PageHeader>
      <Explainer>
        <p>
          The <strong>pipeline</strong> is the AI helper. For each trust-checked tool it (1) reads the tool&apos;s own
          website, (2) writes an original listing — description, features, who it&apos;s for, use cases, pricing, FAQ —
          and (3) decides: publish, send to your review queue, or reject. It runs every 20 minutes while switched on
          in Settings. This page is its logbook.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body />
      </Suspense>
    </>
  );
}
