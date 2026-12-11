import { Suspense } from "react";
import { CandidateList } from "@/components/admin/candidate-list";
import { Explainer, Loading, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "Review queue" };

async function Body({ searchParams }: { searchParams: Promise<{ offset?: string }> }) {
  const { offset } = await searchParams;
  return (
    <CandidateList
      basePath="/admin/review"
      showFilters={false}
      filters={{ status: "needs_review", offset: Math.max(0, Number(offset) || 0) }}
      empty={{
        title: "The queue is empty",
        body: "Nothing needs you right now. Tools the system is unsure about will appear here.",
      }}
    />
  );
}

export default function ReviewPage({ searchParams }: PageProps<"/admin/review">) {
  return (
    <>
      <PageHeader title="Review queue" sub="Tools the system could not confidently publish or reject." />
      <Explainer>
        <p>
          Tools land here when the system is <strong>not sure</strong> whether to publish them.
          Open one, read the trust details, then approve (it goes live) or reject (it is hidden).
        </p>
        <p>
          <strong>Has an AI draft</strong> (low trust or low AI confidence): open it, press <em>Open the listing</em>,
          check the text, then <em>Publish now</em>. <strong>No draft</strong> (website could not be read): write the
          listing yourself in the form at the bottom, or reject it.
        </p>
      </Explainer>
      <Suspense fallback={<Loading />}>
        <Body searchParams={searchParams as Promise<{ offset?: string }>} />
      </Suspense>
    </>
  );
}
