"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";

/** Shown when a page could not get its data in time (e.g. the database was waking up). */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="page-pad mx-auto flex max-w-3xl flex-col gap-4 py-24">
      <h1 className="font-display text-3xl font-semibold tracking-tight">This page is taking too long</h1>
      <p className="text-muted">Our server did not answer in time. This is usually over in a few seconds.</p>
      <div className="flex flex-wrap items-center gap-5">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-lg bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-signal-hover"
        >
          Try again
        </button>
        <Link href="/" className="text-sm font-medium text-signal hover:text-signal-hover">
          Back home
        </Link>
      </div>
    </main>
  );
}
