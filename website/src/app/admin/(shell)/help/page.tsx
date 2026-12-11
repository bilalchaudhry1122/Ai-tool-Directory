import { PageHeader, th, td } from "@/components/admin/ui";

export const metadata = { title: "How it works" };

const PAGES = [
  ["Overview", "A summary: how many tools are at each stage, today's AI spend, and whether automation is on."],
  ["Candidates", "Every tool the robots have found, with its trust score. Nothing here is public."],
  ["Review queue", "Tools the system was unsure about, waiting for your approve or reject decision."],
  ["Tools", "Finished listings. Only those marked 'Live on site' are visible to visitors. Edit or remove them here."],
  ["Blog", "News roundups written by AI for keywords you choose, from public news feeds and Hacker News. Add keywords, switch the robot and auto-publish on or off, publish or reject posts, or press Write now."],
  ["Sources", "Where tools are discovered: Hacker News and GitHub (official APIs) and directory websites like Futurepedia and AI Kendra (via their sitemaps). Turn a source off, run it now, or add a new directory website."],
  ["Pipeline", "The logbook of the AI helper that reads websites and writes descriptions."],
  ["Costs", "What the AI has cost, per day and per provider."],
  ["Activity", "A permanent history of changes made from this admin."],
  ["Settings", "Switches for automation and limits. Everything starts off."],
];

const TERMS = [
  ["Candidate", "A tool found by a robot but not yet approved. Stored in the candidates table with its name, link, a short snippet from where it was found, and its trust result."],
  ["Tool", "A finished listing with name, category, description, price type and tags. Created when a candidate is approved."],
  ["Trust score", "A number 0–100 for how safe the website looks. 65+ looks trustworthy, 40–64 unclear, under 40 risky."],
  ["Trust signals", "The individual checks behind the score: secure connection, website loads, real product page, domain age, GitHub activity, Google's dangerous-site list."],
  ["Robots.txt", "A file where websites say whether robots may read them. If a site says no, we respect it and mark the tool 'Check by hand'."],
  ["Pipeline", "The AI helper that reads a website and drafts a category and original description."],
  ["Auto-publish / auto-reject", "Automation for clear-cut cases: safe, high-trust AI tools go live on their own; unsafe ones, duplicates and non-AI products are rejected. Everything in between waits in the review queue. Switch either off in Settings."],
  ["Duplicate", "The same tool found twice. We skip exact copies and near-copies automatically."],
];

const STORED = [
  ["Candidates", "Name, website link, source, when it was found, short source snippet, trust score and signal details."],
  ["Tools", "Name, link, category, price type, tags, description, status, trust score, publish date."],
  ["Sources", "Which sites we search, on/off switch, and a history of each run."],
  ["Blog keywords and posts", "Your keywords, and each post: title, text, the news sources it links to, the tools it suggests, and the result of its checks (also kept for attempts that failed)."],
  ["AI calls", "Each AI request: provider, model, token counts and cost. No secrets or passwords."],
  ["Activity log", "Who did what and when in this admin."],
  ["Settings", "The automation switches and limits from the Settings page."],
  ["Directory pages read", "Which tool pages on directory websites we have already opened, so each is read only once."],
  ["Page cache", "A saved copy of each website's text so we never download the same page twice."],
  ["Your password", "Never stored. Only a scrambled version (hash) lives in the server's private settings file."],
];

function Table({ head, rows }: { head: [string, string]; rows: string[][] }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th scope="col" className={th}>{head[0]}</th>
            <th scope="col" className={th}>{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([a, b]) => (
            <tr key={a}>
              <th scope="row" className={`${td} w-32 text-left font-medium sm:w-44`}>{a}</th>
              <td className={`${td} text-muted`}>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function HelpPage() {
  return (
    <>
      <PageHeader title="How it works" sub="A plain-English guide to this dashboard." />
      <div className="grid max-w-3xl grid-cols-1 gap-10">
        <section aria-labelledby="flow">
          <h2 id="flow" className="font-display mb-2 text-lg font-semibold">The big picture</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Robots check Hacker News and GitHub every four hours, and directory websites (Futurepedia, AI Kendra) every hour, and save each new AI tool as a <strong>candidate</strong> (name + its own website link only).</li>
            <li>Each candidate&apos;s website is <strong>trust-checked</strong> and scored 0–100.</li>
            <li>The <strong>AI helper</strong> reads each website that passed and writes an original description. Clear, safe AI tools go live on their own; clear problems are rejected.</li>
            <li>Anything unclear waits in the <strong>Review queue</strong> for you to <strong>approve</strong> or <strong>reject</strong>. Live tools are re-checked every week.</li>
          </ol>
        </section>
        <section aria-labelledby="pages">
          <h2 id="pages" className="font-display mb-2 text-lg font-semibold">What each page is for</h2>
          <Table head={["Page", "What it shows"]} rows={PAGES} />
        </section>
        <section aria-labelledby="terms">
          <h2 id="terms" className="font-display mb-2 text-lg font-semibold">Words used here</h2>
          <Table head={["Term", "Meaning"]} rows={TERMS} />
        </section>
        <section aria-labelledby="stored">
          <h2 id="stored" className="font-display mb-2 text-lg font-semibold">What is stored, and where</h2>
          <Table head={["Data", "What it holds"]} rows={STORED} />
        </section>
      </div>
    </>
  );
}
