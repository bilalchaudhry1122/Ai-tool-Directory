import type { Metadata } from "next";
import { GitexDirectory } from "@/components/gitex-directory";
import type { GitexCompany } from "@/lib/gitex";
import { PageBand } from "@/components/page-band";
import data from "@/data/gitex-global-2026.json";

/*
 * GITEX Global 2026: the companies from the "AI" and "Automation" tabs of the exhibitor
 * spreadsheet. The list is made by api/scripts/import_gitex.py (run it again with a new file).
 */

const { counts } = data;

export const metadata: Metadata = {
  title: "GITEX Global 2026: AI and automation companies",
  description: `${counts.companies} AI and automation companies on the GITEX Global 2026 exhibitor list, from ${counts.countries} countries. Search by name, country or field and find each company's stand and website.`,
  alternates: { canonical: "/gitex-global-2026" },
};

export default function GitexPage() {
  const companies: GitexCompany[] = data.companies;
  return (
    <main>
      <PageBand
        crumb="Event"
        title="GITEX Global 2026"
        sub={`AI and automation companies on the GITEX Global 2026 exhibitor list: ${counts.companies} companies from ${counts.countries} countries, with their stand and website.`}
      />
      <div className="page-pad mx-auto max-w-7xl py-10">
        <section aria-labelledby="gitex-list-h">
          <h2 id="gitex-list-h" className="font-display mb-1 text-2xl font-semibold tracking-tight">
            AI and automation exhibitors
          </h2>
          <p className="mb-6 max-w-3xl text-muted">
            {counts.ai} companies are listed under AI and {counts.automation} under Automation; {counts.both} are in both.
            Search, or narrow the list by field and country.
          </p>
          <GitexDirectory companies={companies} />
        </section>
        <p className="mt-8 max-w-3xl text-sm text-muted">
          Source: the GITEX Global 2026 exhibitor directory (company name, country, stand and fields). This
          list is for information only. We are not connected to GITEX, and these companies have not been checked the way
          tools in our directory are.
        </p>
      </div>
    </main>
  );
}
