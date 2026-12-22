import { ImageResponse } from "next/og";

/**
 * Link-preview pictures (1200×630) for chat apps and social sites, drawn in the site's
 * style: the dark grid of the page tops, white title, teal accent.
 */

export const SHARE_SIZE = { width: 1200, height: 630 };

const INK = "#0b1117";
const LINE = "rgba(255,255,255,0.08)";
const TEAL = "#2dd4bf";

export function shareCard({
  eyebrow,
  title,
  sub,
  chips = [],
}: {
  eyebrow: string;
  title: string;
  sub?: string | null;
  chips?: string[];
}): ImageResponse {
  const long = title.length > 48;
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
          backgroundColor: INK,
          backgroundImage: `linear-gradient(to right, ${LINE} 1px, transparent 1px), linear-gradient(to bottom, ${LINE} 1px, transparent 1px)`,
          backgroundSize: "60px 60px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 24, letterSpacing: 3, textTransform: "uppercase", color: "rgba(255,255,255,0.75)" }}>
          <span style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: TEAL }} />
          <span>{eyebrow}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: long ? 60 : 76, fontWeight: 700, lineHeight: 1.06, maxWidth: 1060 }}>{title}</span>
          {sub ? (
            <span style={{ marginTop: 22, fontSize: 32, lineHeight: 1.3, color: "rgba(255,255,255,0.78)", maxWidth: 1000 }}>
              {sub.length > 140 ? `${sub.slice(0, 137).replace(/\s+\S*$/, "")}…` : sub}
            </span>
          ) : null}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 12 }}>
            {chips.filter(Boolean).slice(0, 3).map((c) => (
              <span key={c} style={{ display: "flex", padding: "8px 18px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.25)", fontSize: 24, color: "rgba(255,255,255,0.88)" }}>
                {c}
              </span>
            ))}
          </div>
          <span style={{ fontSize: 28, fontWeight: 700 }}>
            AI Tools <span style={{ color: TEAL, marginLeft: 8 }}>Directory</span>
          </span>
        </div>
      </div>
    ),
    SHARE_SIZE,
  );
}
