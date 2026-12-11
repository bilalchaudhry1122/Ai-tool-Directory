import Link from "next/link";
import { Suspense } from "react";
import { ToolForm } from "@/components/admin/forms";
import { btnDanger, btnPrimary, btnSecondary, fmtDate, hostOf, Loading, PageHeader, Status } from "@/components/admin/ui";
import { adminFetch } from "@/lib/admin-api";
import { listingPath } from "@/lib/format";
import type { AdminTool } from "@/lib/admin-types";
import { publishTool, removeTool } from "../../../actions";

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}

async function Body({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await adminFetch<AdminTool>(`/admin/tools/${id}`);
  const d = t.details ?? {};
  return (
    <>
      <PageHeader title={t.name} sub={hostOf(t.website_url)}>
        <Status value={t.status} />
        {t.status === "published" && t.slug ? (
          <a href={listingPath({ kind: t.kind, slug: t.slug })} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
            View on site
          </a>
        ) : null}
        {t.status === "needs_review" ? (
          <form action={publishTool.bind(null, id)}>
            <button type="submit" className={btnPrimary}>Publish now</button>
          </form>
        ) : null}
      </PageHeader>

      {t.status === "needs_review" ? (
        <p className="mb-6 max-w-prose border-l-2 border-[#b45309] bg-surface px-4 py-3 text-sm">
          This is a <strong>draft</strong> written by the AI. Check it, edit anything below, then press{" "}
          <strong>Publish now</strong>. Visitors cannot see it yet.
        </p>
      ) : null}

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="max-w-2xl">
          <ToolForm tool={t} />
          <form action={removeTool.bind(null, id)} className="mt-10 border-t border-border pt-6">
            <p className="mb-3 text-sm text-muted">
              Removing hides the listing from the public site. The URL stays on file so it is not rediscovered as new.
            </p>
            <button type="submit" className={btnDanger}>Remove from site</button>
          </form>
        </div>

        <aside className="grid content-start gap-5 border-t border-border pt-6 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
          <div>
            <h2 className="font-display text-lg font-semibold">AI-written sections</h2>
            <p className="text-xs text-muted">
              Shown on the public page. Written by {d.ai_model ?? "—"} from the tool&apos;s own website on{" "}
              {fmtDate(d.generated_at)}. Found via {d.source_name ?? "—"}.
            </p>
          </div>
          {d.key_features?.length ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold">Key features</h3>
              <ul className="space-y-1 text-sm text-muted">
                {d.key_features.map((f) => (
                  <li key={f.title}>
                    <strong className="font-medium text-foreground">{f.title}:</strong> {f.detail}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <List title="Who it's for" items={d.audience ?? []} />
          <List title="Use cases" items={d.use_cases ?? []} />
          {d.pricing_summary ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold">Pricing</h3>
              <p className="text-sm text-muted">{d.pricing_summary}</p>
            </div>
          ) : null}
          {d.faq?.length ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold">FAQ</h3>
              <dl className="space-y-2 text-sm">
                {d.faq.map((q) => (
                  <div key={q.question}>
                    <dt className="font-medium">{q.question}</dt>
                    <dd className="text-muted">{q.answer}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </aside>
      </div>
    </>
  );
}

export default function ToolPage({ params }: PageProps<"/admin/tools/[id]">) {
  return (
    <>
      <Link href="/admin/tools" className="mb-4 inline-block text-sm text-muted hover:text-signal">← Tools</Link>
      <Suspense fallback={<Loading />}>
        <Body params={params} />
      </Suspense>
    </>
  );
}
