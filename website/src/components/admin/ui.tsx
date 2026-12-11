import type { ReactNode } from "react";

export const inputCls =
  "w-full rounded-sm border border-border bg-surface px-3 py-2 text-base text-foreground placeholder:text-muted/70 focus-visible:border-signal";
export const btnPrimary =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-sm bg-signal px-4 text-sm font-medium text-white transition-colors duration-200 hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-60";
export const btnSecondary =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors duration-200 hover:border-signal hover:text-signal disabled:cursor-not-allowed disabled:opacity-60";
export const btnDanger =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-sm border border-[#b91c1c]/40 bg-surface px-4 text-sm font-medium text-[#b91c1c] transition-colors duration-200 hover:bg-[#b91c1c] hover:text-white disabled:cursor-not-allowed disabled:opacity-60";
export const th =
  "whitespace-nowrap border-b border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted";
export const td = "border-b border-border px-3 py-3 align-top";

export function PageHeader({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[clamp(1.5rem,1.1rem+1.4vw,2.25rem)] font-semibold tracking-tight">
          {title}
        </h1>
        {sub ? <p className="mt-1 max-w-prose text-sm text-muted">{sub}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

const TONE: Record<string, string> = {
  pass: "#0f766e",
  published: "#0f766e",
  scheduled: "#2563eb",
  success: "#0f766e",
  grey: "#b45309",
  needs_review: "#b45309",
  draft: "#b45309",
  running: "#b45309",
  fail: "#b91c1c",
  rejected: "#b91c1c",
  error: "#b91c1c",
  removed: "#b91c1c",
};

const LABEL: Record<string, string> = {
  needs_review: "Waiting for you",
  draft: "Waiting for you",
  candidate: "Found, not reviewed",
  pass: "Looks trustworthy",
  grey: "Unclear",
  fail: "Looks risky",
  manual: "Check by hand",
  unchecked: "Not checked yet",
  published: "Live on site",
  scheduled: "Scheduled",
  rejected: "Rejected",
  removed: "Removed",
  waiting: "Waiting for AI",
  done: "Listing written",
  skipped: "Could not read site",
};

const HINT: Record<string, string> = {
  pass: "Trust score 65 or higher",
  grey: "Trust score 40–64: a human should decide",
  fail: "Trust score under 40, or flagged by Google as dangerous",
  manual: "The site blocks robots, so only basic checks ran",
  unchecked: "The trust check has not run yet",
  needs_review: "Waiting in the review queue for your decision",
};

/** Dot + word, so state is never carried by color alone. */
export function Status({ value }: { value: string | null | undefined }) {
  const key = value ?? "unchecked";
  const color = TONE[key] ?? "#5c6570";
  const text = LABEL[key] ?? key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm" title={HINT[key]}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      {text}
    </span>
  );
}

/** Plain-language "what is this page" block. Collapsible, open by default. */
export function Explainer({
  title = "What is this page?",
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <details open className="mb-6 border-l-2 border-signal bg-signal-soft/40 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">{title}</summary>
      <div className="mt-2 grid max-w-prose gap-2 text-muted">{children}</div>
    </details>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border-y border-border py-12">
      <p className="font-display text-lg font-semibold">{title}</p>
      {children ? <p className="mt-1 max-w-prose text-sm text-muted">{children}</p> : null}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <p role="status" className="py-8 text-sm text-muted">
      {label}…
    </p>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

const OUTCOME: Record<string, string> = {
  publish: "Published automatically",
  review: "Sent to your review queue",
  reject: "Rejected automatically",
  retry: "Waiting to retry (the AI service had an error)",
};

/** What the AI pipeline decided for a candidate, and why. */
export function DecisionBox({ decision }: { decision: import("@/lib/admin-types").Decision }) {
  const shown =
    decision.outcome === "review" && !decision.automatic
      ? "Held for your review (automation is switched off)"
      : OUTCOME[decision.outcome] ?? decision.outcome;
  return (
    <div className="border-l-2 border-signal bg-surface px-4 py-3 text-sm">
      <p className="font-medium">{shown}</p>
      <ul className="mt-1 list-disc pl-5 text-muted">
        {(decision.reasons ?? []).map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted tabular-nums">
        AI confidence {decision.ai_confidence == null ? "—" : `${Math.round(decision.ai_confidence * 100)}%`} · copied
        from website {Math.round((decision.copy_ratio ?? 0) * 100)}% · model {decision.model ?? "none"} ·{" "}
        {fmtDate(decision.decided_at)}
      </p>
    </div>
  );
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function Score({ value }: { value: number | null | undefined }) {
  return (
    <span className="tabular-nums">{value === null || value === undefined ? "—" : value.toFixed(0)}</span>
  );
}
