"use client";

import { useState } from "react";
import { CheckIcon, ShareIcon } from "@/components/icons";

/** Uses the phone's share sheet when available, otherwise copies the link. */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* user closed the share sheet */
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors duration-200 hover:border-signal hover:text-signal"
    >
      {copied ? <CheckIcon /> : <ShareIcon />}
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}
