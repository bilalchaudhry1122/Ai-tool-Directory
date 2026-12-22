import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon, CheckIcon, CodeIcon, ExternalIcon, ForkIcon, ShieldCheckIcon, StarIcon } from "@/components/icons";
import { ShareButton } from "@/components/share-button";
import { ToolGrid } from "@/components/tool-card";
import { ToolLogo, ToolPreview } from "@/components/tool-logo";
import { TrustChecklist } from "@/components/trust-checklist";
import { getTool, SITE_URL } from "@/lib/api";
import { catStyle, getCategory } from "@/lib/categories";
import { PriceBadge } from "@/components/price-badge";
import { fmtCount, fmtDay, hostOf, listingPath, priceLabel, TRUST_COPY, TRUST_LABEL } from "@/lib/format";
import type { ListingKind, RepoFacts, ToolFull } from "@/lib/types";
import { clip, ldJson, pageMeta } from "@/lib/seo";

/**
 * One listing page, shared by /tools/[slug] (AI tools) and /repos/[slug] (GitHub repos).
 * A listing opened under the wrong section is sent to its own address.
 */

export async function listingMetadata(slug: string): Promise<Metadata> {
  const tool = await getTool(slug).catch(() => null);
  if (!tool) return { title: "Not found", robots: { index: false } };
  return pageMeta({
    title: tool.kind === "repo"
      ? `${tool.repo?.full_name ?? tool.name}: AI GitHub repository`
      : `${tool.name}: features, pricing and alternatives`,
    description: listingDescription(tool),
    path: listingPath(tool),
    ownImage: true,
  });
}

/**
 * The search-result snippet: the one-line tagline is often too short (under 70 characters),
 * so the start of the description follows it, cut at a word.
 */
function listingDescription(t: ToolFull): string {
  const tagline = t.tagline?.trim().replace(/[.!]?$/, ".") ?? "";
  if (tagline.length >= 110) return clip(tagline);
  const body = t.description.replace(/\s+/g, " ").trim();
  return clip(tagline && !body.startsWith(t.tagline ?? "") ? `${tagline} ${body}` : body || tagline);
}

export function ListingDetailPage({ params, expect }: { params: Promise<{ slug: string }>; expect: ListingKind }) {
  return (
    <main className="page-pad mx-auto max-w-7xl py-8 md:py-10">
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Detail params={params} expect={expect} />
      </Suspense>
    </main>
  );
}

function Card({ id, title, children }: { id?: string; title?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="card p-6 md:p-7">
      {title ? (
        <h2 id={id} className="font-display mb-4 text-xl font-semibold tracking-tight">
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  );
}

function Takeaway({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-border bg-background/60 p-4 ${className}`}>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <div className="text-sm leading-relaxed text-foreground">{children}</div>
    </div>
  );
}

/** The listing for search engines, plus the breadcrumb trail shown above it. */
function jsonLd(t: ToolFull) {
  const page = `${SITE_URL}${listingPath(t)}`;
  const category = getCategory(t.category);
  const isRepo = t.kind === "repo";
  const crumbs = [
    { name: isRepo ? "GitHub repos" : "All tools", url: `${SITE_URL}${isRepo ? "/repos" : "/tools"}` },
    ...(category && !isRepo ? [{ name: category.name, url: `${SITE_URL}/categories/${category.slug}` }] : []),
    { name: t.name, url: page },
  ];
  const breadcrumb = {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.url })),
  };
  const item = isRepo
    ? {
        "@type": "SoftwareSourceCode",
        name: t.name,
        description: t.tagline ?? t.description,
        codeRepository: t.website_url,
        mainEntityOfPage: page,
        ...(t.repo?.language ? { programmingLanguage: t.repo.language } : {}),
        ...(t.repo?.license ? { license: `https://spdx.org/licenses/${t.repo.license}` } : {}),
      }
    : {
        "@type": "SoftwareApplication",
        name: t.name,
        description: t.tagline ?? t.description,
        url: t.website_url,
        mainEntityOfPage: page,
        ...(t.logo_url ? { image: t.logo_url } : {}),
        applicationCategory: category?.name ?? "AI tool",
        operatingSystem: "Web",
        // Only prices we know: free and open-source tools cost nothing, freemium ones have a free plan.
        ...(t.price_type === "free" || t.price_type === "open-source" || t.price_type === "freemium"
          ? { offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }
          : {}),
      };
  return ldJson({ "@context": "https://schema.org", "@graph": [item, breadcrumb] });
}

/** Stars, forks, language, licence and dates from GitHub. */
function RepoFactList({ repo }: { repo: RepoFacts }) {
  const rows: [React.ReactNode, string, string][] = [
    [<StarIcon key="s" className="h-4 w-4 text-[#b45309]" />, "Stars", repo.stars.toLocaleString("en")],
    [<ForkIcon key="f" className="h-4 w-4 text-muted" />, "Forks", repo.forks.toLocaleString("en")],
    [<CodeIcon key="c" className="h-4 w-4 text-muted" />, "Language", repo.language ?? "Not stated"],
    [null, "Licence", repo.license ?? "Not stated"],
    [null, "Last code update", fmtDay(repo.pushed_at)],
  ];
  return (
    <dl className="grid gap-2 text-sm">
      {rows.map(([icon, label, value]) => (
        <div key={label} className="flex items-center justify-between gap-3">
          <dt className="flex items-center gap-2 text-muted">
            {icon ?? <span className="w-4" aria-hidden />}
            {label}
          </dt>
          <dd className="font-medium tabular-nums text-foreground">{value}</dd>
        </div>
      ))}
      {repo.archived ? (
        <p className="mt-1 rounded-lg bg-background px-3 py-2 text-xs text-muted">
          Archived by its owner: read-only, no longer updated.
        </p>
      ) : null}
    </dl>
  );
}

async function Detail({ params, expect }: { params: Promise<{ slug: string }>; expect: ListingKind }) {
  const { slug } = await params;
  const t = await getTool(slug);
  if (!t) notFound();
  if (t.kind !== expect) permanentRedirect(listingPath(t));
  const category = getCategory(t.category);
  const paragraphs = t.description.split(/\n{2,}/).filter(Boolean);
  const host = hostOf(t.website_url);
  const isRepo = t.kind === "repo";
  const repo = t.repo;
  const sectionHref = isRepo ? "/repos" : "/tools";
  const categoryHref = category ? (isRepo ? `/repos?category=${category.slug}` : `/categories/${category.slug}`) : null;
  const visit = (
    <a
      href={t.website_url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-signal px-5 text-base font-semibold text-white transition-colors duration-200 hover:bg-signal-hover"
    >
      {isRepo ? "View on GitHub" : "Visit website"} <ExternalIcon />
      <span className="sr-only"> ({host}, opens in a new tab)</span>
    </a>
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(t) }} />
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link href={sectionHref} className="inline-flex items-center gap-1.5 hover:text-signal">
          <ArrowLeftIcon /> {isRepo ? "GitHub repos" : "All tools"}
        </Link>
        <span aria-hidden>/</span>
        {category && categoryHref ? (
          <Link href={categoryHref} className="hover:text-signal">{category.name}</Link>
        ) : null}
        <span aria-hidden>/</span>
        <span className="text-foreground">{t.name}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 content-start gap-6">
          {/* Header card */}
          <section className="card p-6 md:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <ToolLogo name={t.name} src={t.logo_url} size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] font-bold leading-tight tracking-tight">
                    {t.name}
                  </h1>
                  {t.trust === "high" || t.trust === "medium" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-signal-soft px-2.5 py-1 text-xs font-semibold text-signal">
                      <ShieldCheckIcon className="h-3.5 w-3.5" />
                      Trust checked{t.trust_score != null ? ` · ${Math.round(t.trust_score)}/100` : ""}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-muted">
                  {isRepo && repo?.full_name ? `github.com/${repo.full_name}` : host} · Listed {fmtDay(t.listed_at)}
                </p>
                {t.tagline ? <p className="mt-4 text-lg leading-relaxed text-foreground">{t.tagline}</p> : null}
                <ul className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="Tags">
                  {category && categoryHref ? (
                    <li>
                      <Link
                        href={categoryHref}
                        style={catStyle(t.category)}
                        className="cat-fill inline-block rounded-full px-3 py-1 font-medium transition-opacity hover:opacity-90"
                      >
                        {category.name}
                      </Link>
                    </li>
                  ) : null}
                  {isRepo && repo ? (
                    <li className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 font-medium">
                      <StarIcon className="h-3.5 w-3.5 text-[#b45309]" /> {fmtCount(repo.stars)}
                      <span className="sr-only"> stars</span>
                    </li>
                  ) : (
                    <li className="inline-flex [&>span]:px-3 [&>span]:py-1 [&>span]:text-sm">
                      <PriceBadge price={t.price_type} />
                    </li>
                  )}
                  {t.tags.map((tag) => (
                    <li key={tag}>
                      <Link
                        href={`${sectionHref}?q=${encodeURIComponent(tag)}`}
                        className="rounded-full border border-border px-3 py-1 text-muted hover:border-signal hover:text-signal"
                      >
                        #{tag}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Visit card on small screens (sidebar holds it on large screens) */}
          <div className="lg:hidden">{visit}</div>

          <Card id="takeaways" title="Key takeaways">
            <div className="grid gap-3 sm:grid-cols-2">
              <Takeaway label="What it is">{t.tagline ?? paragraphs[0]}</Takeaway>
              <Takeaway label="Best for">
                {t.audience.length ? (
                  <ul className="grid gap-1">
                    {t.audience.slice(0, 3).map((a) => (
                      <li key={a} className="flex gap-2">
                        <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-signal" /> {a}
                      </li>
                    ))}
                  </ul>
                ) : (
                  "Not stated on the website."
                )}
              </Takeaway>
              {isRepo && repo ? (
                <Takeaway label="Repository" className="sm:col-span-2">
                  <span className="font-medium">
                    {fmtCount(repo.stars)} stars · {repo.language ?? "language not stated"}
                  </span>
                  <span className="mt-1 block text-muted">
                    {repo.license ? `${repo.license} licence` : "Licence not stated"} · last code update{" "}
                    {fmtDay(repo.pushed_at)}
                  </span>
                </Takeaway>
              ) : (
                <Takeaway label="Pricing" className="sm:col-span-2">
                  <span className="font-medium">{priceLabel(t.price_type)}</span>
                  {t.pricing_summary ? <span className="mt-1 block text-muted">{t.pricing_summary}</span> : null}
                </Takeaway>
              )}
              <Takeaway label="Trust" className="sm:col-span-2">
                <span className="font-medium">
                  {TRUST_LABEL[t.trust]}
                  {t.trust_score != null ? ` · ${Math.round(t.trust_score)}/100` : ""}
                </span>
                <TrustChecklist signals={t.trust_signals ?? []} publishBar={t.publish_bar} repo={isRepo}
                  price={t.price_type} level={t.trust} fallback={TRUST_COPY[t.trust]} />
              </Takeaway>
            </div>
          </Card>

          <Card id="about" title={`What is ${t.name}?`}>
            <div className="space-y-4 leading-relaxed">
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </Card>

          {t.key_features.length ? (
            <Card id="features" title="Key features">
              <ul className="grid gap-3 sm:grid-cols-2">
                {t.key_features.map((f) => (
                  <li key={f.title} className="rounded-xl border border-border p-4">
                    <p className="font-semibold">{f.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{f.detail}</p>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {t.use_cases.length ? (
            <Card id="uses" title="Use cases">
              <ul className="grid gap-2.5">
                {t.use_cases.map((u) => (
                  <li key={u} className="flex gap-3 leading-relaxed">
                    <CheckIcon className="mt-1 h-4 w-4 shrink-0 text-signal" /> {u}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {t.audience.length ? (
            <Card id="who" title="Who it’s for">
              <ul className="flex flex-wrap gap-2">
                {t.audience.map((a) => (
                  <li key={a} className="rounded-full bg-signal-soft px-3 py-1.5 text-sm font-medium text-signal">{a}</li>
                ))}
              </ul>
            </Card>
          ) : null}

          {isRepo ? null : (
          <Card id="pricing" title="Pricing">
            <p className="font-semibold">{priceLabel(t.price_type)}</p>
            {t.pricing_summary ? <p className="mt-1 leading-relaxed text-muted">{t.pricing_summary}</p> : null}
            <p className="mt-3 text-sm text-muted">
              Prices change often. Check{" "}
              <a href={t.website_url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-signal hover:underline">
                {host}
              </a>{" "}
              before you buy.
            </p>
          </Card>
          )}

          {t.faq.length ? (
            <Card id="faq" title="Frequently asked questions">
              <div className="divide-y divide-border">
                {t.faq.map((q) => (
                  <details key={q.question} className="group py-3 first:pt-0 last:pb-0">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-medium">
                      {q.question}
                      <span aria-hidden className="text-xl text-muted transition-transform duration-200 group-open:rotate-45">+</span>
                    </summary>
                    <p className="pb-1 leading-relaxed text-muted">{q.answer}</p>
                  </details>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        {/* Sticky side card */}
        <aside className="hidden lg:block">
          <div className="card sticky top-24 grid gap-4 p-5">
            {t.image_url ? <ToolPreview name={t.name} src={t.image_url} /> : null}
            {isRepo && repo ? (
              <RepoFactList repo={repo} />
            ) : (
              <p className="text-center">
                <PriceBadge price={t.price_type} size="md" />
              </p>
            )}
            {visit}
            <ShareButton title={t.name} />
            <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted">
              {t.source_name ? `Discovered via ${t.source_name}. ` : ""}Written from {host}. Not sponsored.
            </p>
          </div>
        </aside>
      </div>

      {t.alternatives.length ? (
        <section aria-labelledby="alts" className="mt-10">
          <h2 id="alts" className="font-display mb-4 text-2xl font-semibold tracking-tight">
            {isRepo ? "Similar repos" : `Alternatives to ${t.name}`}
          </h2>
          <ToolGrid tools={t.alternatives} cols="sm:grid-cols-2 xl:grid-cols-4" empty="" />
        </section>
      ) : null}
    </>
  );
}
