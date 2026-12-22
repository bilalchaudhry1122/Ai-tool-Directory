import { SITE_URL } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";

/**
 * /llms.txt: a short plain-text map of the site for AI assistants and answer engines
 * (https://llmstxt.org). Google Search does not use it; it only helps AI tools find the
 * right pages. Facts only, no instructions to the reader.
 */
export function GET() {
  const lines = [
    "# AI Tools Directory",
    "",
    "> A directory of AI tools and open-source AI projects. Every listing is safety-checked (secure connection, working product page, domain age and other signals give a trust score) and described in plain words from the tool's own website. Listings are not sponsored.",
    "",
    "## Main pages",
    "",
    `- [All AI tools](${SITE_URL}/tools): search and filter every listed tool by category and price`,
    `- [AI GitHub repositories](${SITE_URL}/repos): open-source AI projects with stars, language and licence`,
    `- [Blog](${SITE_URL}/blog): AI news roundups with every story linked to its source, and buyer's guides`,
    "",
    "## Categories",
    "",
    ...CATEGORIES.map((c) => `- [${c.name} AI tools](${SITE_URL}/categories/${c.slug}): ${c.blurb}`),
    "",
    "## Optional",
    "",
    `- [Sitemap](${SITE_URL}/sitemap.xml): every tool, repository and post`,
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
