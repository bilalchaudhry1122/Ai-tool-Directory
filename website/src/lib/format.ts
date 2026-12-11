import type { PriceType, TrustLevel } from "./types";

export const PRICE_LABEL: Record<PriceType, string> = {
  free: "Free",
  freemium: "Freemium",
  paid: "Paid",
  "open-source": "Open source",
  unknown: "Pricing unclear",
};

export const PRICE_FILTERS: PriceType[] = ["free", "freemium", "paid", "open-source"];

export const TRUST_LABEL: Record<TrustLevel, string> = {
  high: "High trust",
  medium: "Medium trust",
  low: "Low trust",
  unchecked: "Trust pending",
};

export const TRUST_COPY: Record<TrustLevel, string> = {
  high: "Passed our automated checks with a strong score.",
  medium: "Passed our automated checks, but some signals were missing or weak.",
  low: "Few positive signals. Look closely before signing up or paying.",
  unchecked: "Automated checks have not run yet.",
};

export function priceLabel(p: PriceType | null | undefined): string {
  return PRICE_LABEL[p ?? "unknown"] ?? PRICE_LABEL.unknown;
}

export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** 54919 -> "54.9k", 1200000 -> "1.2M", 999 -> "999". */
export function fmtCount(n: number | null | undefined): string {
  const v = n ?? 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(v);
}

/** A listing's own address: GitHub repos live under /repos, everything else under /tools. */
export function listingPath(t: { kind: "tool" | "repo"; slug: string }): string {
  return `${t.kind === "repo" ? "/repos" : "/tools"}/${t.slug}`;
}
