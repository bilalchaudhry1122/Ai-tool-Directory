import type { PriceType, TrustLevel, TrustSignal } from "@/lib/types";

/**
 * The "Trust" box on a listing page, written for a visitor deciding whether to try the tool.
 * From the saved website checks (api/app/services/trust.py) it picks what helps that decision:
 * a one-line verdict, the good signs in plain words, and anything worth knowing with a practical
 * tip. Red "take care" only for real dangers (no secure connection, site down, on Google's unsafe
 * list); a thin or very new website is amber "worth knowing". Checks that did not run are left out (they say nothing about the tool), and so is our
 * internal process; "How we check every tool" is folded away for anyone who wants it.
 */

type Note = { text: string; tip: string; serious?: boolean };

function age(days: number): string {
  if (days >= 730) return "over 2 years";
  if (days >= 365) return "over a year";
  if (days >= 60) return `about ${Math.round(days / 30.4)} months`;
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** What to do about a brand-new website depends on what it costs. */
function payTip(price: PriceType | null | undefined): string {
  switch (price) {
    case "free":
    case "open-source":
      return "It is free, so trying it costs little, but think twice before sharing personal data.";
    case "freemium":
      return "Start with the free plan before you pay.";
    case "paid":
      return "Look for a free trial or a refund policy before you pay.";
    default:
      return "Look for reviews before you pay.";
  }
}

function read(signals: TrustSignal[], repo: boolean, price: PriceType | null | undefined) {
  const good: string[] = [];
  const notes: Note[] = [];
  for (const s of signals) {
    const v = s.score;
    if (v == null) continue; // not checked: nothing to tell the visitor
    switch (s.name) {
      case "https":
        if (v >= 1) good.push("Secure connection");
        else notes.push({ text: "No secure connection (no padlock in the address bar).", tip: "Do not enter passwords or payment details.", serious: true });
        break;
      case "reachable":
        if (v >= 1) good.push(repo ? "Project page works" : "Website works");
        else notes.push({ text: "The website did not open when we last checked.", tip: "It may be down for now, or gone.", serious: true });
        break;
      case "content":
        if (repo) {
          if (v < 0.5) notes.push({ text: "Very little information on the project page.", tip: "Read the code and issues before relying on it." });
        } else if (v >= 1) good.push("Policy, contact and pricing pages");
        else if (v >= 0.5) notes.push({ text: "Some usual pages are missing: we could not find all of privacy policy, terms, contact and pricing.", tip: "Check how your data is used before you sign up." });
        else notes.push({ text: "Very little information on the website.", tip: "Look for who runs it and how your data is used before you sign up or pay." });
        break;
      case "domain_age":
        if (s.days == null) break;
        if (s.days >= 90) good.push(`Online for ${age(s.days)}`);
        else notes.push({ text: `New website: ${age(s.days)} old when we checked.`, tip: `New tools can be great. ${payTip(price)}` });
        break;
      case "github_repo":
        if (v >= 0.7) good.push("Active GitHub project");
        else notes.push({ text: "Young or quiet project: few stars, new, or no recent code updates.", tip: "Check recent activity and open issues before relying on it." });
        break;
      case "safe_browsing":
        if (v >= 1) good.push("Not on Google's malware and phishing list");
        else notes.push({ text: "Google lists this website as unsafe.", tip: "Do not visit it.", serious: true });
        break;
    }
  }
  return { good, notes };
}

function verdict(good: string[], notes: Note[], level: TrustLevel, fallback: string): string {
  if (!good.length && !notes.length) return fallback;
  if (notes.some((n) => n.serious)) return "Take care: we found a problem with this website.";
  if (level === "low") return "Few good signs. Look closely before you sign up or pay.";
  if (notes.length === 1) return "Mostly good, with one thing worth knowing.";
  if (notes.length > 1) return `Mostly good, with ${notes.length} things worth knowing.`;
  return "Everything we checked looks good.";
}

export function TrustChecklist({ signals, publishBar, repo = false, price, level, fallback }: {
  signals: TrustSignal[];
  level: TrustLevel;
  publishBar?: number | null;
  repo?: boolean;
  price?: PriceType | null;
  /** Shown when there are no check results (very old listings). */
  fallback: string;
}) {
  const { good, notes } = read(signals, repo, price);
  const what = repo ? "project" : "tool";
  return (
    <>
      <p className="mt-1 text-muted">{verdict(good, notes, level, fallback)}</p>

      {good.length ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Good signs">
          {good.map((g) => (
            <li key={g} className="inline-flex items-center gap-1.5 rounded-lg bg-[#f0fdf4] px-2.5 py-1 text-[0.8125rem] font-medium text-[#166534]">
              <span aria-hidden className="font-bold">✓</span>
              {g}
            </li>
          ))}
        </ul>
      ) : null}

      {notes.length ? (
        <div className={`mt-3 rounded-lg border p-3 ${notes.some((n) => n.serious) ? "border-[#fecaca] bg-[#fef2f2]" : "border-[#fde68a] bg-[#fffbeb]"}`}>
          <p className="font-semibold">Worth knowing</p>
          <ul className="mt-1.5 grid gap-2">
            {notes.map((n) => (
              <li key={n.text} className="flex gap-2">
                <span aria-hidden className={`font-bold ${n.serious ? "text-[#b91c1c]" : "text-[#b45309]"}`}>!</span>
                <span>
                  {n.text} <span className="text-muted">{n.tip}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <details className="group mt-4 border-t border-border pt-3">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 font-medium marker:hidden">
          How we check every {what}
          <span aria-hidden className="text-lg leading-none text-signal transition-transform duration-200 group-open:rotate-45">+</span>
        </summary>
        <ul className="mt-1 grid gap-2 pb-1 text-muted">
          {[
            `We test the ${repo ? "project page" : "website"}: a secure connection, that it works, ${repo ? "and its GitHub activity" : "its policy pages and how long it has been online"}.`,
            `Our AI reads it to confirm it is a real AI ${repo ? "project" : "product"}. Scams, adult and gambling sites are turned down.`,
            publishBar != null
              ? `Only ${what}s scoring ${Math.round(publishBar)}/100 or more go live on their own; the rest are checked by a person first.`
              : `Only ${what}s with a high enough score go live on their own; the rest are checked by a person first.`,
            "Nothing here is sponsored, and listings are checked again over time.",
          ].map((r) => (
            <li key={r} className="flex gap-2.5">
              <span aria-hidden className="mt-0.5 grid h-[1.125rem] w-[1.125rem] shrink-0 place-items-center rounded-[5px] border border-signal bg-signal-soft text-[0.75rem] font-bold leading-none text-signal">
                ✓
              </span>
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
