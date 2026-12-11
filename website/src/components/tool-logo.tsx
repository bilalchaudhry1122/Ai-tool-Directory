"use client";

import { useState } from "react";

const SIZES = {
  sm: "h-8 w-8 rounded-lg text-sm",
  md: "h-11 w-11 rounded-xl text-base",
  lg: "h-20 w-20 rounded-2xl text-3xl",
} as const;

/** The tool's own share image; removes itself if it fails to load. */
export function ToolPreview({ name, src }: { name: string; src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background">
      {/* eslint-disable-next-line @next/next/no-img-element -- preview lives on the tool's own domain */}
      <img
        src={src}
        alt={`${name} website preview`}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="aspect-[1.91/1] w-full object-cover"
        ref={(img) => {
          if (img && img.complete && img.naturalWidth === 0) setFailed(true);
        }}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

/**
 * The tool's own logo (taken from its website). Falls back to its first letter when the
 * site has no icon or the image fails to load, so a broken image is never shown.
 */
export function ToolLogo({
  name,
  src,
  size = "md",
}: {
  name: string;
  src: string | null | undefined;
  size?: keyof typeof SIZES;
}) {
  const [failed, setFailed] = useState(false);
  const box = `${SIZES[size]} shrink-0 overflow-hidden border border-border bg-white`;
  if (!src || failed) {
    return (
      <span
        className={`${box} grid place-items-center bg-signal-soft font-display font-semibold text-signal`}
        aria-hidden
      >
        {name.trim().charAt(0).toUpperCase() || "?"}
      </span>
    );
  }
  return (
    <span className={`${box} grid place-items-center p-1`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- logos live on each tool's own domain */}
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full object-contain"
        // An image that fails before React hydrates never reaches onError; catch it here.
        ref={(img) => {
          if (img && img.complete && img.naturalWidth === 0) setFailed(true);
        }}
        onError={() => setFailed(true)}
      />
    </span>
  );
}
