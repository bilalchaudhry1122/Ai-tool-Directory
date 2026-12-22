import { SHARE_SIZE, shareCard } from "@/lib/share-card";

/** The site's default link preview; blog posts and listings have their own. */
export const alt = "AI Tools Directory: find the right AI tool, checked and explained";
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareCard({
    eyebrow: "AI tools, checked and explained",
    title: "Find the right AI tool.",
    sub: "Every listing is safety-checked and described in plain words from its own website.",
    chips: ["Trust checked", "Pricing", "Alternatives"],
  });
}
