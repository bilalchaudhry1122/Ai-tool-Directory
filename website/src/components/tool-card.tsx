import Link from "next/link";
import { CodeIcon, StarIcon } from "@/components/icons";
import { NewBadge } from "@/components/new-badge";
import { PriceBadge } from "@/components/price-badge";
import { ToolLogo } from "@/components/tool-logo";
import { catStyle, getCategory } from "@/lib/categories";
import { fmtCount, fmtDay, listingPath, TRUST_LABEL } from "@/lib/format";
import type { ToolCard as Tool } from "@/lib/types";

/** GitHub repo card: owner avatar, name, owner/repo, description; stars, language and date. */
function RepoCard({ tool, showNew }: { tool: Tool; showNew: boolean }) {
  const repo = tool.repo;
  return (
    <Link
      href={listingPath(tool)}
      className="card lift group flex h-full flex-col p-5"
    >
      <div className="flex items-start gap-3">
        <span className="lift-logo flex shrink-0"><ToolLogo name={tool.name} src={tool.logo_url} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-display truncate text-base font-semibold tracking-tight text-foreground group-hover:text-signal">
            {tool.name}
          </p>
          <p className="truncate text-sm text-muted">{repo?.full_name ?? "GitHub repository"}</p>
        </div>
        {showNew ? <NewBadge listedAt={tool.listed_at} className="mt-0.5 shrink-0" /> : null}
      </div>
      <p className="mt-3 line-clamp-2 flex-1 text-sm leading-relaxed text-muted">{tool.tagline ?? ""}</p>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3 text-xs">
        <span className="flex min-w-0 items-center gap-3">
          {repo ? (
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <StarIcon className="h-3.5 w-3.5 text-[#b45309]" />
              <span className="tabular-nums">{fmtCount(repo.stars)}</span>
              <span className="sr-only"> stars</span>
            </span>
          ) : (
            <span className="font-semibold text-signal">Open source</span>
          )}
          {repo?.language ? (
            <span className="inline-flex min-w-0 items-center gap-1 text-muted">
              <CodeIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{repo.language}</span>
            </span>
          ) : null}
          {repo?.archived ? <span className="text-muted">Archived</span> : null}
        </span>
        <span className="shrink-0 tabular-nums text-muted">{fmtDay(tool.listed_at)}</span>
      </div>
    </Link>
  );
}

/** Grid card: logo, name, category, tagline; price, trust and date in the footer. */
/** `showNew`: mark listings from the last 3 days. Off where the list is already newest-first. */
export function ToolCard({ tool, showNew = true }: { tool: Tool; showNew?: boolean }) {
  if (tool.kind === "repo") return <RepoCard tool={tool} showNew={showNew} />;
  const category = getCategory(tool.category);
  return (
    <Link
      href={listingPath(tool)}
      style={catStyle(tool.category)}
      className="card lift group flex h-full flex-col p-5"
    >
      <div className="flex items-start gap-3">
        <span className="lift-logo flex shrink-0"><ToolLogo name={tool.name} src={tool.logo_url} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-display truncate text-base font-semibold tracking-tight text-foreground group-hover:text-signal">
            {tool.name}
          </p>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <span className="cat-dot h-2 w-2 shrink-0 rounded-full" aria-hidden />
            <span className="truncate">{category?.name ?? tool.category}</span>
          </p>
        </div>
        {showNew ? <NewBadge listedAt={tool.listed_at} className="mt-0.5 shrink-0" /> : null}
      </div>
      <p className="mt-3 line-clamp-2 flex-1 text-sm leading-relaxed text-muted">
        {tool.tagline ?? ""}
      </p>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3 text-xs">
        <PriceBadge price={tool.price_type} />
        <span className="flex items-center gap-3 text-muted">
          <span>{TRUST_LABEL[tool.trust]}</span>
          <span className="tabular-nums">{fmtDay(tool.listed_at)}</span>
        </span>
      </div>
    </Link>
  );
}

export function ToolGrid({
  tools,
  empty,
  cols = "sm:grid-cols-2 xl:grid-cols-3",
  showNew = true,
}: {
  tools: Tool[];
  empty: React.ReactNode;
  cols?: string;
  showNew?: boolean;
}) {
  if (tools.length === 0) {
    return <div className="card px-5 py-10 text-center text-muted">{empty}</div>;
  }
  return (
    <ul className={`grid grid-cols-1 gap-4 ${cols}`}>
      {tools.map((t) => (
        <li key={t.slug}>
          <ToolCard tool={t} showNew={showNew} />
        </li>
      ))}
    </ul>
  );
}

export function ApiDown({ what = "The tool list" }: { what?: string }) {
  return (
    <p role="status" className="card border-l-4 border-l-[#b45309] px-4 py-3 text-sm">
      {what} is temporarily unavailable. Please try again in a minute.
    </p>
  );
}
