"use client";

import { useSyncExternalStore } from "react";

const NEW_FOR_MS = 3 * 24 * 60 * 60 * 1000;
const noSubscribe = () => () => {};

/**
 * "New" for listings from the last 3 days. Decided in the browser (pages are cached, so the
 * server's clock would go stale); the server renders nothing, so there is no hydration mismatch.
 */
export function NewBadge({ listedAt, className = "" }: { listedAt: string | null | undefined; className?: string }) {
  const isNew = useSyncExternalStore(
    noSubscribe,
    () => (listedAt ? Date.now() - new Date(listedAt).getTime() < NEW_FOR_MS : false),
    () => false,
  );
  if (!isNew) return null;
  return (
    <span
      className={`whitespace-nowrap rounded-full border border-signal/30 px-2 py-px text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-signal ${className}`}
    >
      New
    </span>
  );
}
