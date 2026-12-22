import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { GuideArticle } from "@/components/guide-article";
import { NewsArticle } from "@/components/news-article";
import { getPost, SITE_URL } from "@/lib/api";
import { authorOf, SITE_NAME } from "@/lib/post-schema";
import { fitTitle } from "@/lib/seo";

/** Every blog post lives here: news roundups and guides, each with its own layout. */
export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const post = await getPost((await params).slug).catch(() => null);
  if (!post) return { title: "Not found", robots: { index: false } };
  const path = `/blog/${post.slug}`; // the current address, also when an old one was opened
  // From the blog editor; empty fields fall back like Yoast: SEO title -> title, social -> SEO.
  const title = post.seo_title || post.title;
  const description = post.meta_description || post.summary || undefined;
  const socialTitle = post.og_title || title;
  const socialDescription = post.og_description || description;
  return {
    title: fitTitle(title),
    description,
    alternates: { canonical: post.canonical_url || path },
    robots: { index: !post.noindex, follow: !post.nofollow },
    authors: [{ name: authorOf(post) }],
    openGraph: {
      title: socialTitle,
      description: socialDescription,
      type: "article",
      url: `${SITE_URL}${path}`,
      siteName: SITE_NAME,
      publishedTime: post.published_at ?? undefined,
      modifiedTime: post.updated_at ?? undefined,
      section: post.keyword,
      tags: post.tags,
      // the picture itself comes from opengraph-image.tsx (social image, featured image or cover)
    },
    twitter: { card: "summary_large_image", title: socialTitle, description: socialDescription },
  };
}

export default function BlogPostPage({ params }: PageProps<"/blog/[slug]">) {
  return (
    <main>
      <Suspense fallback={<p className="page-pad mx-auto max-w-[66rem] py-10 text-sm text-muted">Loading…</p>}>
        <Post params={params} />
      </Suspense>
    </main>
  );
}

async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();
  // The post's address was changed in the editor: old links move to the new one.
  if (post.slug !== slug) permanentRedirect(`/blog/${post.slug}`);
  return post.kind === "guide" ? <GuideArticle post={post} /> : <NewsArticle post={post} />;
}
