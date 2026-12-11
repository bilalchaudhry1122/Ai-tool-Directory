import Link from "next/link";
import { fmtDay } from "@/lib/format";
import type { BlogPost } from "@/lib/types";
import { authorOf } from "@/lib/post-schema";

/** The post's tags, each linking to every post with that tag. */
export function PostTags({ tags }: { tags?: string[] }) {
  if (!tags?.length) return null;
  return (
    <nav aria-label="Tags" className="mt-10 flex flex-wrap items-center gap-2 border-t border-border pt-6 text-sm">
      <span className="font-medium text-muted">Tags:</span>
      {tags.map((t) => (
        <Link
          key={t}
          href={`/blog?tag=${encodeURIComponent(t)}`}
          className="inline-flex min-h-9 items-center rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors duration-200 hover:border-(--cat) hover:text-(--cat)"
        >
          #{t}
        </Link>
      ))}
    </nav>
  );
}

/** Says plainly when a person reviewed and edited the AI-written post. */
export function EditedNote({ post }: { post: BlogPost }) {
  if (!post.edited_at) return null;
  return (
    <p className="mt-2 leading-relaxed text-muted">
      Reviewed and edited by {post.author_name ? authorOf(post) : "our team"} on {fmtDay(post.edited_at)}.
    </p>
  );
}
