"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/admin/actions";

const NAV = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/candidates", label: "Candidates" },
  { href: "/admin/review", label: "Review queue" },
  { href: "/admin/tools", label: "Tools" },
  { href: "/admin/blog", label: "Blog" },
  { href: "/admin/sources", label: "Sources" },
  { href: "/admin/pipeline", label: "Pipeline" },
  { href: "/admin/costs", label: "Costs" },
  { href: "/admin/activity", label: "Activity" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/help", label: "How it works" },
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {NAV.map((item) => {
        const active =
          "exact" in item && item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center whitespace-nowrap rounded-sm border-l-2 px-3 text-sm font-medium transition-colors duration-200 ${
              active
                ? "border-signal bg-signal-soft/60 text-signal"
                : "border-transparent text-muted hover:bg-ink-faint hover:text-foreground"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
      <form action={logoutAction} className="lg:mt-6">
        <button
          type="submit"
          className="flex min-h-11 w-full cursor-pointer items-center whitespace-nowrap rounded-sm border-l-2 border-transparent px-3 text-sm font-medium text-muted transition-colors duration-200 hover:bg-ink-faint hover:text-foreground"
        >
          Sign out
        </button>
      </form>
    </nav>
  );
}
