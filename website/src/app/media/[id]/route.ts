import { apiMediaUrl } from "@/lib/api";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A picture uploaded in the blog editor, passed through from the API. A picture never changes
 * (a new upload gets a new id), so browsers and the image optimizer may keep it for good.
 */
export async function GET(_req: Request, ctx: RouteContext<"/media/[id]">) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return new Response("Not found", { status: 404 });
  const res = await fetch(apiMediaUrl(id), { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res) return new Response("Picture temporarily unavailable", { status: 503 });
  if (!res.ok) return new Response("Not found", { status: res.status === 404 ? 404 : 502 });
  return new Response(res.body, {
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
