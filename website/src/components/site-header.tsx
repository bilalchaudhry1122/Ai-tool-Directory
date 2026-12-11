"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SearchIcon } from "@/components/icons";

const NAV = [
  { href: "/tools", label: "All tools", match: (p: string) => p === "/tools" || p.startsWith("/tools/") },
  { href: "/#categories", label: "Categories", match: (p: string) => p.startsWith("/categories") },
  { href: "/repos", label: "GitHub repos", match: (p: string) => p.startsWith("/repos") },
  { href: "/blog", label: "Blog", match: (p: string) => p.startsWith("/blog") },
  { href: "/gitex-global-2026", label: "GITEX 2026", match: (p: string) => p.startsWith("/gitex-global-2026") },
  { href: "/#how", label: "How it works", match: () => false },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-ink-line bg-ink/95 text-ink-text backdrop-blur-md">
      <div className="page-pad mx-auto flex h-16 max-w-7xl items-center justify-between gap-4">
        <Link href="/" className="font-display whitespace-nowrap text-[1.25rem] font-semibold tracking-tight text-white">
          AI Tools Directory
        </Link>

        <nav className="hidden items-center gap-6 lg:flex xl:gap-7" aria-label="Primary">
          {NAV.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative whitespace-nowrap py-1 text-sm font-medium transition-colors duration-200 ${
                  active ? "text-white" : "text-ink-muted hover:text-white"
                }`}
              >
                {item.label}
                {active ? <span className="absolute -bottom-[1.3rem] left-0 h-0.5 w-full bg-signal-bright" aria-hidden /> : null}
              </Link>
            );
          })}
          <Link
            href="/tools"
            className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-signal px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-signal-hover"
          >
            <SearchIcon />
            Find a tool
          </Link>
        </nav>

        <button
          type="button"
          className="min-h-11 cursor-pointer rounded-xl border border-ink-line px-4 text-sm font-medium text-ink-text lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>

      {open ? (
        <div id="mobile-nav" className="page-pad border-t border-ink-line bg-ink py-3 lg:hidden">
          <nav className="mx-auto flex max-w-7xl flex-col" aria-label="Mobile">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="py-3 text-base font-medium text-ink-text"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
