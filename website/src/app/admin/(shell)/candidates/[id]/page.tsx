import Link from "next/link";
import { Suspense } from "react";
import { ApproveForm, DraftButton } from "@/components/admin/forms";
import {
  DecisionBox,
  btnPrimary,
  btnDanger,
  btnSecondary,
  fmtDate,
  hostOf,
  Loading,
  PageHeader,
  Score,
  Status,
  td,
  th,
  inputCls,
} from "@/components/admin/ui";
import { adminFetch } from "@/lib/admin-api";
import type { Candidate } from "@/lib/admin-types";
import { generateListing, recheckCandidate, rejectCandidate } from "../../../actions";

async function Body({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await adminFetch<Candidate>(`/admin/candidates/${id}`);
  const signals = c.trust_breakdown?.signals ?? [];
  const SIGNAL_NAME: Record<string, string> = {
    https: "Secure connection (HTTPS)",
    reachable: "Website loads",
    content: "Looks like a real product page",
    domain_age: "How long the domain has existed",
    github_repo: "GitHub activity (stars, age, updates)",
    safe_browsing: "Google dangerous-site list",
  };
  const open = !c.tool_id && c.status !== "rejected";
  const draft = c.decision?.draft;
  const draftError = c.decision?.draft_error;
  // The pipeline skipped it: the page is built by JavaScript, so the full AI writer saw almost no text.
  const unreadable = (c.decision?.reasons ?? []).some((r) => r.startsWith("Website could not be read"));

  return (
    <>
      <PageHeader title={c.name} sub={hostOf(c.website_url)}>
        <a
          href={c.website_url}
          target="_blank"
          rel="noopener noreferrer"
          className={btnSecondary}
        >
          Open site
        </a>
        <form action={recheckCandidate.bind(null, id)}>
          <button type="submit" className={btnSecondary}>
            Re-run trust check
          </button>
        </form>
      </PageHeader>

      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-y border-border py-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted">Status</dt>
          <dd className="mt-1"><Status value={c.status} /></dd>
        </div>
        <div>
          <dt className="text-muted">Trust</dt>
          <dd className="mt-1">
            <span className="font-figures mr-2 text-xl font-semibold"><Score value={c.trust_score} /></span>
            <Status value={c.trust_status} />
          </dd>
        </div>
        <div>
          <dt className="text-muted">Source</dt>
          <dd className="mt-1">{c.source ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted">Found by us</dt>
          <dd className="mt-1">{fmtDate(c.found_at)}</dd>
        </div>
        <div>
          <dt className="text-muted">Listed by the source</dt>
          <dd className="mt-1">{c.listed_at ? fmtDate(c.listed_at) : "—"}</dd>
        </div>
        <div>
          <dt className="text-muted">Same-tool key</dt>
          <dd className="mt-1 break-all font-mono text-xs">{c.dedupe_key ?? "—"}</dd>
        </div>
      </dl>

      <section className="mt-8" aria-labelledby="ai">
        <h2 id="ai" className="font-display mb-2 text-lg font-semibold">AI listing</h2>
        {c.decision ? (
          <DecisionBox decision={c.decision} />
        ) : (
          <p className="text-sm text-muted">
            The AI has not written a listing for this tool yet. It runs automatically every 20 minutes when the
            pipeline is on, or you can run it now.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {c.tool_id ? (
            <Link href={`/admin/tools/${c.tool_id}`} className={btnPrimary}>
              Open the listing
            </Link>
          ) : c.status !== "rejected" ? (
            <form action={generateListing.bind(null, id)}>
              <button type="submit" className={btnSecondary}>
                {unreadable ? "Try reading the website again" : "Write listing with AI now"}
              </button>
            </form>
          ) : null}
        </div>
      </section>

      <section className="mt-8" aria-labelledby="signals">
        <h2 id="signals" className="font-display mb-1 text-lg font-semibold">Trust signals</h2>
        <p className="mb-3 max-w-prose text-sm text-muted">
          The trust score is built from the checks below. <strong>Importance</strong> is how much each check counts.
          A check that could not be measured is left out, not counted against the tool.
        </p>
        {signals.length === 0 ? (
          <p className="text-sm text-muted">Not checked yet. Run a trust check above.</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[28rem] text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className={th}>Signal</th>
                  <th scope="col" className={`${th} text-right`}>Importance</th>
                  <th scope="col" className={`${th} text-right`}>Result</th>
                  <th scope="col" className={th}>Detail</th>
                </tr>
              </thead>
              <tbody>
                {signals.map((s) => (
                  <tr key={s.name}>
                    <td className={td}>{SIGNAL_NAME[s.name] ?? s.name}</td>
                    <td className={`${td} text-right tabular-nums`}>{s.weight}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {s.score === null ? "not measured" : `${Math.round(s.score * 100)}%`}
                    </td>
                    <td className={`${td} text-muted`}>{s.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {c.robots_allowed === false ? (
          <p className="mt-3 text-sm text-muted">
            This site&apos;s robots.txt disallows automated reading, so only passive checks ran.
            Review it by hand.
          </p>
        ) : null}
      </section>

      {c.raw_text ? (
        <details className="mt-8 border-y border-border py-3">
          <summary className="cursor-pointer text-sm font-medium">Source post text (for context only)</summary>
          <p className="mt-3 max-w-prose whitespace-pre-wrap text-sm text-muted">{c.raw_text}</p>
        </details>
      ) : null}

      {open ? (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_20rem]">
          <section aria-labelledby="approve">
            <h2 id="approve" className="font-display mb-1 text-lg font-semibold">Or write the listing yourself</h2>
            {draft ? (
              <div className="mb-4 border-l-2 border-signal bg-surface px-4 py-3 text-sm">
                <p className="font-medium">Filled in by the AI. Check every field before publishing.</p>
                <p className="mt-1 text-muted">
                  The website could not be read in full, so the AI wrote this from its{" "}
                  {draft.from.length ? draft.from.join(", ").replace(/, ([^,]*)$/, " and $1") : "name"}.
                  Open the site and fix anything that is wrong. Nothing is published until you press the button.
                </p>
                {!draft.is_ai_tool ? (
                  <p className="mt-2 font-medium text-[#b45309]">The AI thinks this may not be an AI tool. Consider rejecting it.</p>
                ) : null}
                {draft.copy_ratio > 0.5 ? (
                  <p className="mt-2 font-medium text-[#b45309]">
                    The description repeats a lot of the site&apos;s own wording. Rewrite it in your own words.
                  </p>
                ) : null}
                <p className="mt-2 text-xs text-muted tabular-nums">
                  AI confidence {Math.round(draft.confidence * 100)}% · copied {Math.round(draft.copy_ratio * 100)}% · model{" "}
                  {draft.model ?? "none"} · {fmtDate(draft.made_at)}
                </p>
              </div>
            ) : (
              <p className="mb-3 text-sm text-muted">
                Fill this in to publish. The AI fills it in for queued tools automatically, a few each hour, or press the
                button to do it now.
              </p>
            )}
            {draftError && !draft ? (
              <p className="mb-3 text-sm text-muted">
                Last try ({fmtDate(draftError.at)}): {draftError.reason}.
              </p>
            ) : null}
            <div className="mb-5">
              <DraftButton id={id} again={!!draft} />
            </div>
            <ApproveForm key={draft?.made_at ?? "empty"} id={id} name={c.name} draft={draft} />
          </section>
          <section aria-labelledby="reject">
            <h2 id="reject" className="font-display mb-3 text-lg font-semibold">Reject</h2>
            <form action={rejectCandidate.bind(null, id)} className="grid gap-3">
              <label className="grid gap-1.5 text-sm font-medium">
                Reason (optional)
                <input name="reason" maxLength={500} className={inputCls} />
              </label>
              <div>
                <button type="submit" className={btnDanger}>Reject candidate</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}

export default function CandidatePage({ params }: PageProps<"/admin/candidates/[id]">) {
  return (
    <>
      <Link href="/admin/candidates" className="mb-4 inline-block text-sm text-muted hover:text-signal">
        ← Candidates
      </Link>
      <Suspense fallback={<Loading />}>
        <Body params={params} />
      </Suspense>
    </>
  );
}
