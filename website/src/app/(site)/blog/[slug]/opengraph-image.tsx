import { ImageResponse } from "next/og";
import { apiMediaUrl, getPost } from "@/lib/api";
import { topicColor } from "@/lib/categories";
import { fmtDay } from "@/lib/format";

/** The post's cover as its share image (link previews in chat apps and social sites). */
export const alt = "Guide cover";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#0b1117";

/** `a` mixed with `b` (weight of a, 0..1): the same deepened topic colour the page cover uses. */
function mix(a: string, b: string, w: number): string {
  const ch = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) * w + ch(b, i) * (1 - w)));
  return `rgb(${out.join(",")})`;
}

/** The picture as a data URL: next/og refuses to fetch from internal addresses such as the API. */
async function pictureData(id: string): Promise<string | null> {
  const res = await fetch(apiMediaUrl(id), { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res?.ok) return null;
  const type = res.headers.get("content-type") ?? "image/jpeg";
  return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPost((await params).slug).catch(() => null);
  // A picture chosen in the editor (social image, else featured image) fills the card.
  const picture = post?.og_image ?? post?.image;
  const data = picture ? await pictureData(picture.id) : null;
  if (picture && data) {
    return new ImageResponse(
      (
        // eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by next/og, not a page
        <img
          src={data}
          alt={picture.alt}
          width={size.width}
          height={size.height}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ),
      size,
    );
  }
  const keyword = post?.keyword ?? "AI news";
  const title = post?.title ?? "AI news, explained";
  const headlines = (post?.content.points ?? []).map((p) => p.heading).slice(0, 3);
  const bg = mix(topicColor(keyword), INK, 0.74);
  const line = "rgba(255,255,255,0.09)";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          color: "white",
          backgroundColor: bg,
          backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
          backgroundSize: "60px 60px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 24,
            letterSpacing: 3,
            textTransform: "uppercase",
            color: "rgba(255,255,255,0.8)",
          }}
        >
          <span>{post?.kind === "guide" ? "Guide" : "AI news, explained"}</span>
          <span>{fmtDay(post?.published_at)}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 30, fontWeight: 700, color: "rgba(255,255,255,0.75)" }}>{keyword}</span>
          <span style={{ marginTop: 12, fontSize: 60, fontWeight: 700, lineHeight: 1.08, maxWidth: 1000 }}>{title}</span>
          {headlines.length ? (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 28, gap: 8 }}>
              {headlines.map((h, i) => (
                <span key={h} style={{ display: "flex", fontSize: 26, color: "rgba(255,255,255,0.88)" }}>
                  <span style={{ width: 52, color: "rgba(255,255,255,0.55)" }}>{String(i + 1).padStart(2, "0")}</span>
                  {h}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <span style={{ fontSize: 24, fontWeight: 700 }}>AI Tools Directory</span>
      </div>
    ),
    size,
  );
}
