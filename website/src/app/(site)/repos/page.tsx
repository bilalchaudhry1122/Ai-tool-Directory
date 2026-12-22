import type { Metadata } from "next";
import { Suspense } from "react";
import { pagedPath, pageMeta } from "@/lib/seo";
import { PageBand } from "@/components/page-band";
import { ToolBrowser, type RawFilters } from "@/components/tool-browser";

export async function generateMetadata({ searchParams }: PageProps<"/repos">): Promise<Metadata> {
  return pageMeta({
    title: "AI GitHub repositories",
    description:
      "Open-source AI projects on GitHub: agents, models, coding tools and more. Newest first, with stars, language and licence.",
    path: pagedPath("/repos", await searchParams),
  });
}

export default function ReposPage({ searchParams }: PageProps<"/repos">) {
  return (
    <main>
      <PageBand
        title="AI GitHub repositories"
        sub="Open-source AI projects you can run, read and change yourself. Newest first, with stars, language and licence from GitHub."
      />
      <div className="page-pad mx-auto max-w-7xl py-10">
        <Suspense fallback={<p className="text-sm text-muted">Loading repositories…</p>}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Results({ searchParams }: { searchParams: Promise<RawFilters> }) {
  return <ToolBrowser raw={await searchParams} kind="repo" />;
}
