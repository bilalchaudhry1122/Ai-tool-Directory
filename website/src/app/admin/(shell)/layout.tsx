import Link from "next/link";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/nav";

export default function ShellLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="border-b border-border bg-surface px-3 py-3 lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r lg:py-6">
        <Link
          href="/admin"
          className="font-display mb-3 block px-3 text-lg font-semibold tracking-tight lg:mb-6"
        >
          Directory admin
        </Link>
        <Suspense fallback={<div className="h-11" aria-hidden />}>
          <AdminNav />
        </Suspense>
      </aside>
      <main className="page-pad min-w-0 flex-1 py-8">{children}</main>
    </div>
  );
}
