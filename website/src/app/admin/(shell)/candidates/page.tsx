import { Suspense } from "react";
import { CandidateList } from "@/components/admin/candidate-list";
import { Explainer, Loading, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "Candidates" };

type SP = { status?: string; trust_status?: string; source?: string; q?: string; offset?: string };

async function Body({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  return (
    <CandidateList
      basePath="/admin/candidates"
      filters={{ ...sp, offset: Math.max(0, Number(sp.offset) || 0) }}
      empty={{
        title: "No candidates match",
        body: "Change the filters, or wait for the next discovery run.",
      }}
    />
  );
}

export default function CandidatesPage({ searchParams }: PageProps<"/admin/candidates">) {
  return (
    <>
      <PageHeader title="Candidates" sub="Everything discovery has found, with its trust result." />
      <Explainer>
        <p>
          A <strong>candidate</strong> is an AI tool our robots found on Hacker News or GitHub.
          Nothing on this page is public. It is a waiting room: each tool is checked, then you decide.
        </p>
        <p>
          <strong>Trust</strong> is a score from 0 to 100 showing how safe the website looks
          (65+ looks trustworthy, 40–64 unclear, under 40 risky). Hover a status to see what it means.
          Click a name to see exactly how its score was worked out.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body searchParams={searchParams as Promise<SP>} />
      </Suspense>
    </>
  );
}
