import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="page-pad mx-auto flex max-w-3xl flex-1 flex-col gap-4 py-24">
      <h1 className="font-display text-3xl font-semibold tracking-tight">
        Not found
      </h1>
      <p className="text-muted">That page is not in the index.</p>
      <Link
        href="/"
        className="w-fit text-sm font-medium text-signal hover:text-signal-hover"
      >
        Back home
      </Link>
      </main>
      <SiteFooter />
    </>
  );
}
