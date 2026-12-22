import { Suspense } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

/** Same-height dark placeholder so the page does not jump while the header streams in. */
function HeaderShell() {
  return <div className="sticky top-0 z-40 h-16 border-b border-ink-line bg-ink" aria-hidden />;
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={<HeaderShell />}>
        <SiteHeader />
      </Suspense>
      {/* At least a screen tall: while a page streams in, the footer starts below the fold
          instead of sitting under "Loading…" and jumping away (a large layout shift). */}
      <div className="min-h-svh flex-1">{children}</div>
      <SiteFooter />
    </>
  );
}
