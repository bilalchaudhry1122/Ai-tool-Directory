import Link from "next/link";
import { Suspense } from "react";
import { Explainer, PageHeader, Loading, Status, th, td, btnSecondary } from "@/components/admin/ui";
import { adminFetch } from "@/lib/admin-api";
import type { Overview } from "@/lib/admin-types";
import { runTrustChecks } from "../actions";

export const metadata = { title: "Overview" };

function Stat({ label, value, href }: { label: string; value: string | number; href?: string }) {
  const body = (
    <>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="font-figures mt-1 text-3xl font-semibold">{value}</dd>
    </>
  );
  return href ? (
    <Link href={href} className="block py-3 hover:text-signal">
      {body}
    </Link>
  ) : (
    <div className="py-3">{body}</div>
  );
}

function Breakdown({ title, data }: { title: string; data: Record<string, number> }) {
  const rows = Object.entries(data);
  return (
    <section aria-labelledby={`h-${title}`}>
      <h2 id={`h-${title}`} className="font-display mb-2 text-lg font-semibold">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Nothing yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th className={th}>State</th>
              <th className={`${th} text-right`}>Count</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k}>
                <td className={td}>
                  <Status value={k} />
                </td>
                <td className={`${td} text-right tabular-nums`}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

async function OverviewBody() {
  const o = await adminFetch<Overview>("/admin/overview");
  const total = Object.values(o.candidates_by_status).reduce((a, b) => a + b, 0);
  const published = o.tools_by_status.published ?? 0;
  const unchecked = o.candidates_by_trust.unchecked ?? 0;
  return (
    <>
      <section aria-labelledby="flow" className="mb-8">
        <h2 id="flow" className="font-display mb-2 text-lg font-semibold">How a tool travels</h2>
        <ol className="grid gap-px border border-border bg-border text-sm sm:grid-cols-4">
          {[
            ["1. Found", total, "Robots collect tools from Hacker News, GitHub, Futurepedia and AI Kendra."],
            ["2. Trust-checked", total - unchecked, "Each website is checked for safety and scored 0–100."],
            ["3. Waiting for you", o.needs_review, "Unclear tools wait here for your approve / reject decision."],
            ["4. Live on site", published, "Approved tools that visitors can see."],
          ].map(([label, n, text]) => (
            <li key={label as string} className="bg-surface p-3">
              <p className="font-medium">{label}</p>
              <p className="font-figures my-1 text-3xl font-semibold">{n}</p>
              <p className="text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <dl className="grid grid-cols-2 gap-x-8 border-y border-border sm:grid-cols-4">
        <Stat label="Candidates" value={total} href="/admin/candidates" />
        <Stat label="Needs review" value={o.needs_review} href="/admin/review" />
        <Stat label="Published" value={published} href="/admin/tools?status=published" />
        <Stat label="AI spend today" value={`$${o.ai_cost_today_usd.toFixed(2)}`} href="/admin/costs" />
      </dl>

      {unchecked > 0 ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-l-2 border-signal bg-signal-soft/40 px-4 py-3">
          <p className="text-sm">
            <strong className="font-semibold tabular-nums">{unchecked}</strong> candidates have no
            trust check yet. The worker checks about 600 an hour; you can start a batch now.
          </p>
          <form action={runTrustChecks}>
            <button type="submit" className={btnSecondary}>
              Check 25 now
            </button>
          </form>
        </div>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <Breakdown title="Candidates by status" data={o.candidates_by_status} />
        <Breakdown title="Candidates by trust" data={o.candidates_by_trust} />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <Breakdown title="AI pipeline" data={o.candidates_by_pipeline} />
        <section aria-labelledby="spend">
          <h2 id="spend" className="font-display mb-2 text-lg font-semibold">AI spend today</h2>
          <p className="font-figures text-3xl font-semibold">
            ${o.ai_cost_today_usd.toFixed(3)}{" "}
            <span className="text-base font-normal text-muted">of ${o.settings.daily_ai_cap_usd.toFixed(2)} daily cap</span>
          </p>
          <div className="mt-3 h-2 w-full bg-border" aria-hidden>
            <div
              className="h-2 bg-signal"
              style={{ width: `${Math.min(100, (o.ai_cost_today_usd / Math.max(o.settings.daily_ai_cap_usd, 0.0001)) * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-muted">
            This month <span className="font-figures tabular-nums">${o.ai_cost_month_usd.toFixed(2)}</span> of $
            {o.settings.monthly_ai_cap_usd.toFixed(2)}. All AI work pauses when either cap is reached.
          </p>
        </section>
      </div>

      <section className="mt-8">
        <h2 className="font-display mb-2 text-lg font-semibold">Automation</h2>
        <ul className="text-sm">
          {(
            [
              ["AI listing pipeline", o.settings.pipeline_enabled],
              ["Auto-publish", o.settings.auto_publish_enabled],
              ["Auto-reject", o.settings.auto_reject_enabled],
            ] as const
          ).map(([label, on]) => (
            <li key={label} className="flex justify-between border-b border-border py-2">
              <span>{label}</span>
              <span className={on ? "font-medium text-signal" : "text-muted"}>{on ? "On" : "Off"}</span>
            </li>
          ))}
        </ul>
        <Link href="/admin/settings" className="mt-3 inline-block text-sm font-medium text-signal">
          Change settings
        </Link>
      </section>
    </>
  );
}

export default function OverviewPage() {
  return (
    <>
      <PageHeader title="Overview" sub="Where discovery, trust checks and publishing stand right now." />
      <Explainer>
        <p>
          This site finds AI tools automatically, checks them, and publishes only the ones you approve.
          This page is the summary. Use the menu on the left to look at each stage.
        </p>
        <p>New here? Open <Link href="/admin/help" className="font-medium text-signal">How it works</Link> for a plain-English guide.</p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <OverviewBody />
      </Suspense>
    </>
  );
}
