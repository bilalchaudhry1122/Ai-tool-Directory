import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBand } from "@/components/page-band";
import { ToolBrowser, type RawFilters } from "@/components/tool-browser";
import { CATEGORIES, getCategory, isCategorySlug } from "@/lib/categories";

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">) {
  const { slug } = await params;
  const category = getCategory(slug);
  if (!category) return { title: "Category" };
  return {
    title: `${category.name} AI tools`,
    description: `${category.blurb}. Every tool is safety-checked and described from its own website.`,
    alternates: { canonical: `/categories/${slug}` },
  };
}

export default function CategoryPage({ params, searchParams }: PageProps<"/categories/[slug]">) {
  return (
    <main>
      <Suspense fallback={<div className="ink-grid h-40 border-b border-ink-line" aria-hidden />}>
        <Body params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Body({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<RawFilters>;
}) {
  const { slug } = await params;
  if (!isCategorySlug(slug)) notFound();
  const category = getCategory(slug)!;
  return (
    <>
      <PageBand
        crumb={
          <>
            <Link href="/tools" className="hover:text-white">All tools</Link>
            <span className="mx-2" aria-hidden>/</span>
            <span className="text-ink-text">{category.name}</span>
          </>
        }
        title={`${category.name} AI tools`}
        sub={`${category.blurb}. Every tool is safety-checked and described from its own website.`}
      />
      <div className="page-pad mx-auto max-w-7xl py-10">
        <ToolBrowser raw={await searchParams} fixedCategory={slug} />
      </div>
    </>
  );
}
