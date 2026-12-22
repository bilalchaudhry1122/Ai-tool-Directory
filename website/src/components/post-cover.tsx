import Image from "next/image";
import { topicStyle } from "@/lib/categories";
import { fmtDay } from "@/lib/format";
import type { MediaRef } from "@/lib/types";

type Variant = "card" | "wide" | "lead" | "hero";

const SHAPE: Record<Variant, string> = {
  card: "aspect-[16/9]",
  wide: "aspect-[16/9] rounded-xl",
  lead: "aspect-[16/11] rounded-2xl",
  hero: "aspect-[16/11] rounded-2xl sm:aspect-[5/2]",
};

/**
 * A post's cover, drawn from the post itself (no copied photos): the topic colour with the
 * site's grid, a masthead and date, the topic in big type, the story count as a large
 * outlined numeral and, where there is room, the headlines as cover lines.
 * Everything on it is also in the text next to it, so it is hidden from screen readers.
 */
export function PostCover({
  keyword,
  date,
  headlines = [],
  variant = "card",
  label = "AI news, explained",
}: {
  label?: string;
  keyword: string;
  date: string | null;
  headlines?: string[];
  variant?: Variant;
}) {
  const count = headlines.length;
  return (
    <div
      aria-hidden
      style={topicStyle(keyword)}
      className={`post-cover @container relative isolate w-full overflow-hidden text-white ${SHAPE[variant]}`}
    >
      {count ? (
        <span className="post-cover-numeral font-display absolute -bottom-[0.18em] -right-[0.04em] -z-10 text-[46cqw] font-bold leading-none">
          {String(count).padStart(2, "0")}
        </span>
      ) : null}
      <div className="absolute inset-0 flex flex-col justify-between p-[5.5cqw]">
        <p className="flex items-center justify-between gap-3 text-[max(0.6875rem,2.1cqw)] font-semibold uppercase tracking-[0.14em] text-white/80">
          <span>{label}</span>
          <span className="tabular-nums tracking-normal">{fmtDay(date)}</span>
        </p>
        <div>
          <p className="font-display max-w-[85%] text-[clamp(1.5rem,10.5cqw,6rem)] font-bold leading-[0.95] tracking-tight text-balance">
            {keyword}
          </p>
          {variant !== "card" && count ? (
            <ol className="mt-[3cqw] hidden max-w-[78%] gap-[1.1cqw] @[30rem]:grid">
              {/* a two-line topic leaves room for two cover lines on the wide hero */}
              {headlines.slice(0, variant === "hero" && keyword.length > 12 ? 2 : 3).map((h, i) => (
                <li key={h} className="flex gap-[1.6cqw] text-[max(0.75rem,2.2cqw)] font-medium leading-snug text-white/90">
                  <span className="font-figures text-white/60">{String(i + 1).padStart(2, "0")}</span>
                  <span className="truncate">{h}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const SIZES: Record<Variant, string> = {
  card: "(min-width: 1280px) 400px, (min-width: 768px) 50vw, 100vw",
  wide: "(min-width: 1024px) 860px, 100vw",
  lead: "(min-width: 1024px) 640px, 100vw",
  hero: "(min-width: 1088px) 1056px, 100vw",
};

/** The post's featured image (chosen in the blog editor) in the cover's place, else the auto-made cover. */
export function PostVisual({
  image,
  priority = false,
  ...cover
}: Parameters<typeof PostCover>[0] & { image?: MediaRef | null; priority?: boolean }) {
  const variant = cover.variant ?? "card";
  if (!image) return <PostCover {...cover} />;
  return (
    <Image
      src={`/media/${image.id}`}
      alt={image.alt}
      width={image.width}
      height={image.height}
      sizes={SIZES[variant]}
      priority={priority}
      className={`h-auto w-full object-cover ${SHAPE[variant]}`}
    />
  );
}
