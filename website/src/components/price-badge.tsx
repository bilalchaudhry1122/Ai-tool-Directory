import { priceLabel } from "@/lib/format";
import type { PriceType } from "@/lib/types";

/** Text/background pairs chosen for AA contrast; colour repeats the label, never replaces it. */
const TONE: Record<PriceType, string> = {
  free: "bg-[#dcfce7] text-[#166534]",
  freemium: "bg-signal-soft text-signal",
  "open-source": "bg-[#ede9fe] text-[#5b21b6]",
  paid: "bg-[#fef3c7] text-[#92400e]",
  unknown: "bg-ink-faint text-muted",
};

export function PriceBadge({ price, size = "sm" }: { price: PriceType | null | undefined; size?: "sm" | "md" }) {
  const tone = TONE[price ?? "unknown"] ?? TONE.unknown;
  const box = size === "md" ? "px-4 py-1 text-sm" : "px-2.5 py-0.5 text-xs";
  return <span className={`inline-block whitespace-nowrap rounded-full font-semibold ${box} ${tone}`}>{priceLabel(price)}</span>;
}
