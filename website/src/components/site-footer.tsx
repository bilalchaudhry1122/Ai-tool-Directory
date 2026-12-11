import Link from "next/link";
import { CATEGORIES } from "@/lib/categories";

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-ink text-ink-muted">
      <div className="page-pad mx-auto grid max-w-7xl gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm">
          <p className="font-display text-lg font-semibold tracking-tight text-white">AI Tools Directory</p>
          <p className="mt-2 text-sm leading-relaxed">
            New AI tools are added every hour. Each one is safety-checked and described in plain words from its
            own website. No paid placements, no fake reviews.
          </p>
        </div>
        <nav aria-label="Categories">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-ink-text">Categories</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link href={`/categories/${c.slug}`} className="transition-colors hover:text-white">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Browse">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-ink-text">Browse</p>
          <ul className="grid gap-2 text-sm">
            <li><Link href="/tools" className="transition-colors hover:text-white">All tools</Link></li>
            <li><Link href="/tools?price=free,freemium,open-source" className="transition-colors hover:text-white">Free to try</Link></li>
            <li><Link href="/repos" className="transition-colors hover:text-white">GitHub repos</Link></li>
            <li><Link href="/repos?sort=stars" className="transition-colors hover:text-white">Most-starred repos</Link></li>
            <li><Link href="/blog" className="transition-colors hover:text-white">Blog: AI news &amp; guides</Link></li>
            <li><Link href="/gitex-global-2026" className="transition-colors hover:text-white">GITEX Global 2026 companies</Link></li>
            <li><Link href="/#how" className="transition-colors hover:text-white">How listings are made</Link></li>
          </ul>
        </nav>
      </div>
      <div className="page-pad mx-auto max-w-7xl border-t border-ink-line py-5 text-xs">
        Tool names and logos belong to their owners. Always check prices on the official website.
      </div>
    </footer>
  );
}
