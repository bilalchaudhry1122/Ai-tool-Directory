import { Suspense } from "react";
import { adminFetch } from "@/lib/admin-api";
import type { SourceRow } from "@/lib/admin-types";
import { Explainer, btnSecondary, fmtDate, Loading, PageHeader, Status, td, th } from "@/components/admin/ui";
import { AddDirectoryForm } from "@/components/admin/forms";
import { runSource, toggleSource } from "../../actions";

export const metadata = { title: "Sources" };

async function Body() {
  const { items } = await adminFetch<{ items: SourceRow[] }>("/admin/sources");
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[44rem] text-left text-sm">
        <caption className="sr-only">Discovery sources</caption>
        <thead>
          <tr>
            <th scope="col" className={th}>Source</th>
            <th scope="col" className={`${th} text-right`}>Candidates</th>
            <th scope="col" className={th}>Last run</th>
            <th scope="col" className={th}>Enabled</th>
            <th scope="col" className={th}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.id}>
              <td className={td}>
                <span className="block font-medium">{s.name}</span>
                <span className="block text-muted">
                  {s.type === "directory" ? "Directory website (via sitemap)" : "Official API"}
                </span>
                {s.progress ? (
                  <span className="mt-1 block text-muted tabular-nums">
                    {Object.values(s.progress).reduce((a, b) => a + b, 0)} pages read ·{" "}
                    {s.progress.found ?? 0} tools found
                    {s.progress.no_link ? ` · ${s.progress.no_link} without a link` : ""}
                    {s.progress.blocked ? ` · ${s.progress.blocked} blocked by robots.txt` : ""}
                    {s.progress.gone ? ` · ${s.progress.gone} pages removed by the site` : ""}
                  </span>
                ) : null}
              </td>
              <td className={`${td} text-right tabular-nums`}>{s.candidates}</td>
              <td className={td}>
                {s.last_run ? (
                  <>
                    <Status value={s.last_run.status} />
                    <span className="block text-muted tabular-nums">
                      {s.last_run.found} found, {s.last_run.new} new · {fmtDate(s.last_run.started_at)}
                    </span>
                    {s.last_run.error ? <span className="block text-[#b91c1c]">{s.last_run.error}</span> : null}
                  </>
                ) : (
                  <span className="text-muted">Never</span>
                )}
              </td>
              <td className={td}>
                <form action={toggleSource.bind(null, s.id, !s.enabled)}>
                  <button type="submit" className={btnSecondary} aria-label={`${s.enabled ? "Disable" : "Enable"} ${s.name}`}>
                    {s.enabled ? "On · turn off" : "Off · turn on"}
                  </button>
                </form>
              </td>
              <td className={td}>
                <form action={runSource.bind(null, s.key)}>
                  <button type="submit" className={btnSecondary} disabled={!s.enabled}>Run now</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SourcesPage() {
  return (
    <>
      <PageHeader title="Sources" sub="Where new tools come from, and how much of each site has been read so far." />
      <Explainer>
        <p>
          A <strong>source</strong> is a place we look for new AI tools. Hacker News and GitHub are read through their
          official APIs every four hours. <strong>Directory websites</strong> (like Futurepedia and AI Kendra) are read
          through their sitemap every hour: we open only tool pages we have not seen before, <strong>newest
          first</strong> (by the date in the site&apos;s sitemap), at most 40 per hour, and take just the tool&apos;s
          name and its own website link. We never copy their descriptions.
        </p>
        <p>
          <strong>No duplicates.</strong> A tool that is already listed, or was found before (even if it was
          rejected or removed), is never added again, even when another site links to it in a slightly
          different way (www, /en, tracking tags, app. sub-domain, &quot;AI&quot; after the name).
        </p>
        <p>
          For a one-time <strong>full import</strong> of a whole directory, run{" "}
          <code className="rounded-sm bg-background px-1">python scripts/backfill_directories.py</code> in the{" "}
          <code className="rounded-sm bg-background px-1">api</code> folder. It reads every tool page at the same polite
          pace (one page every 2.5 seconds) and can be stopped and restarted at any time without losing progress.
        </p>
        <p>
          <strong>Turn off</strong> stops a source from running. <strong>Run now</strong> searches it immediately.
          Duplicates are skipped, so running often is safe.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body />
      </Suspense>
      <section className="mt-12 border-t border-border pt-6" aria-labelledby="add-site">
        <h2 id="add-site" className="font-display mb-1 text-lg font-semibold">Add a directory website</h2>
        <p className="mb-4 max-w-prose text-sm text-muted">
          Only add sites whose terms allow it. The robot always obeys the site&apos;s robots.txt and waits between
          pages. Not sure about the paths? Open one tool page on that site and copy the start of its address.
        </p>
        <AddDirectoryForm />
      </section>
    </>
  );
}
