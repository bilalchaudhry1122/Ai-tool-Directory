import { getTool } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { fmtCount, priceLabel } from "@/lib/format";
import { shareCard } from "@/lib/share-card";

/** Link preview for one tool or GitHub repo: name, tagline, category and price or stars. */
export async function listingShareImage(slug: string) {
  const t = await getTool(slug).catch(() => null);
  if (!t) return shareCard({ eyebrow: "AI Tools Directory", title: "Find the right AI tool." });
  const isRepo = t.kind === "repo";
  return shareCard({
    eyebrow: isRepo ? "Open-source AI on GitHub" : getCategory(t.category)?.name ?? "AI tool",
    title: t.name,
    sub: t.tagline,
    chips: isRepo
      ? [t.repo ? `${fmtCount(t.repo.stars)} stars` : "", t.repo?.language ?? ""]
      : [priceLabel(t.price_type), t.trust === "high" || t.trust === "medium" ? "Trust checked" : ""],
  });
}
