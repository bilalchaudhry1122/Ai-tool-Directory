import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GuideArticle } from "@/components/guide-article";
import { NewsArticle } from "@/components/news-article";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { adminFetch, ApiError } from "@/lib/admin-api";
import type { BlogPost } from "@/lib/types";

export const metadata = { title: "Post preview" };

/** A blog post exactly as visitors will see it, in any status (admin only, never indexed). */
async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let post: BlogPost;
  try {
    post = await adminFetch<BlogPost>(`/admin/blog/posts/${id}/preview`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  return (
    <>
      <div role="status" className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-[#b45309] px-4 py-2 text-center text-sm font-medium text-white">
        <span>Preview: the last saved version. Visitors only see a post after you publish it.</span>
        <Link href={`/admin/blog/${id}`} className="underline underline-offset-2">Back to the editor</Link>
      </div>
      <SiteHeader />
      <main className="flex-1">
        {post.kind === "guide" ? <GuideArticle post={post} /> : <NewsArticle post={post} />}
      </main>
      <SiteFooter />
    </>
  );
}

export default function PostPreviewPage({ params }: PageProps<"/admin/preview/[id]">) {
  return (
    <Suspense fallback={<p className="page-pad py-10 text-sm text-muted">Loading preview…</p>}>
      <Preview params={params} />
    </Suspense>
  );
}
