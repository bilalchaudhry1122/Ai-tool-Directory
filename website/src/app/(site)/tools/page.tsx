import type { Metadata } from "next";
import { Suspense } from "react";
import { pagedPath, pageMeta } from "@/lib/seo";
import { NewsColumn } from "@/components/news-column";
import { PageBand } from "@/components/page-band";
import { ToolBrowser, type RawFilters } from "@/components/tool-browser";

export async function generateMetadata({ searchParams }: PageProps<"/tools">): Promise<Metadata> {
  return pageMeta({
    title: "Browse AI tools",
    description:
      "Search and filter every AI tool in the directory by category and price. Each tool is safety-checked and described from its own website.",
    path: pagedPath("/tools", await searchParams),
  });
}

export default function ToolsPage({ searchParams }: PageProps<"/tools">) {
  return (
    <main>
      <PageBand
        title="All AI tools"
        sub="Search every listed tool, then narrow down by category and price. New tools are added every hour."
      />
      <div className="page-pad mx-auto max-w-7xl py-10">
        <Suspense fallback={<p className="text-sm text-muted">Loading tools…</p>}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Results({ searchParams }: { searchParams: Promise<RawFilters> }) {
  return (
    <ToolBrowser
      raw={await searchParams}
      side={
        <Suspense fallback={null}>
          <NewsColumn />
        </Suspense>
      }
    />
  );
}
