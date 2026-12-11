"use client";

import { useSyncExternalStore } from "react";
import { fmtDay } from "@/lib/format";

const noSubscribe = () => () => {};
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function ago(iso: string, now: number): string {
  const diff = now - new Date(iso).getTime();
  if (diff < 0 || Number.isNaN(diff)) return fmtDay(iso);
  if (diff < HOUR) return `${Math.max(1, Math.round(diff / MIN))} min ago`;
  if (diff < DAY) return `${Math.round(diff / HOUR)}h ago`;
  if (diff < 2 * DAY) return "Yesterday";
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} days ago`;
  return fmtDay(iso);
}

/**
 * "3h ago" for recent dates, the plain date after a week. Worked out in the browser because
 * pages are cached (the server's clock would go stale); the server renders the plain date.
 */
export function TimeAgo({ iso, className }: { iso: string | null | undefined; className?: string }) {
  const label = useSyncExternalStore(
    noSubscribe,
    () => (iso ? ago(iso, Date.now()) : "—"),
    () => fmtDay(iso),
  );
  return (
    <time dateTime={iso ?? undefined} title={fmtDay(iso)} className={`tabular-nums ${className ?? ""}`}>
      {label}
    </time>
  );
}

/** Today's date in the reader's time zone, newspaper style ("Wednesday 9 December 2026"). */
export function Today({ className }: { className?: string }) {
  const label = useSyncExternalStore(
    noSubscribe,
    () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    () => "",
  );
  return <span className={className}>{label}</span>;
}
