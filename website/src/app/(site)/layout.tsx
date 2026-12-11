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
      <div className="flex-1">{children}</div>
      <SiteFooter />
    </>
  );
}
