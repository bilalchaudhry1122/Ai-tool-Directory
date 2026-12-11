import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import { blocks, parseInline } from "@/lib/rich-text";
import type { MediaRef } from "@/lib/types";

const linkCls = "font-medium text-signal underline decoration-signal/30 underline-offset-2 hover:decoration-signal";

function Line({ line }: { line: string }) {
  return (
    <>
      {parseInline(line).map((t, k) =>
        t.type === "bold" ? (
          <strong key={k} className="font-semibold text-foreground">{t.text}</strong>
        ) : t.type === "italic" ? (
          <em key={k}>{t.text}</em>
        ) : t.type === "link" ? (
          t.internal ? (
            <Link key={k} href={t.href} className={linkCls}>{t.text}</Link>
          ) : (
            <a key={k} href={t.href} target="_blank" rel="noopener noreferrer" className={linkCls}>
              {t.text}
            </a>
          )
        ) : (
          <Fragment key={k}>{t.text}</Fragment>
        ),
      )}
    </>
  );
}

/** Heading sizes step down with the level, so the outline is visible at a glance. */
const HEADING: Record<number, { cls: string; gap: string }> = {
  2: { cls: "font-display text-xl font-semibold leading-snug tracking-tight md:text-[1.375rem]", gap: " mt-8" },
  3: { cls: "font-display text-lg font-semibold leading-snug tracking-tight", gap: " mt-6" },
  4: { cls: "text-[1.0625rem] font-semibold leading-snug", gap: " mt-5" },
  5: { cls: "text-base font-semibold leading-snug", gap: " mt-4" },
  6: { cls: "text-sm font-semibold uppercase leading-snug tracking-[0.06em] text-muted", gap: " mt-4" },
};

const Lines = ({ lines }: { lines: string[] }) =>
  lines.map((line, j) => (
    <Fragment key={j}>
      {j > 0 ? <br /> : null}
      <Line line={line} />
    </Fragment>
  ));

/**
 * Blog text: paragraphs, **bold**, *italic*, [links](…), headings (H2–H6), lists, > quotes and
 * uploaded pictures. `className` applies to paragraphs, lists and quotes; `media` gives the size
 * of pictures in the text so the page keeps their space while they load. `base` is the level of
 * the heading the text sits under (1 = the post title, 2 = a section, 3 = a question), so the
 * headings inside it continue the page outline without skipping a level.
 */
export function RichText({ text, className, media, base = 2 }: {
  text: string; className?: string; media?: Record<string, MediaRef>; base?: number;
}) {
  return (
    <>
      {blocks(text, base).map((b, i) => {
        const gap = i > 0 ? " mt-3" : "";
        switch (b.type) {
          case "heading": {
            const H = `h${b.level}` as "h2" | "h3" | "h4" | "h5" | "h6";
            const style = HEADING[b.level] ?? HEADING[6];
            return (
              <H key={i} className={`${style.cls} text-foreground${i > 0 ? style.gap : ""}`}>
                <Line line={b.text} />
              </H>
            );
          }
          case "ul":
          case "ol": {
            const List = b.type;
            return (
              <List key={i} className={`${className ?? ""}${gap} grid gap-1.5 pl-6 ${b.type === "ul" ? "list-disc" : "list-decimal"} marker:text-(--cat)`}>
                {b.items.map((item, j) => (
                  <li key={j} className="pl-1"><Line line={item} /></li>
                ))}
              </List>
            );
          }
          case "quote":
            return (
              <blockquote key={i} className={`${className ?? ""}${gap} border-l-4 border-(--cat) pl-4 italic`}>
                <Lines lines={b.lines} />
              </blockquote>
            );
          case "img": {
            const m = media?.[b.id];
            return (
              <figure key={i} className={i > 0 ? "mt-6" : ""}>
                {m ? (
                  <Image
                    src={`/media/${b.id}`}
                    alt={b.alt}
                    width={m.width}
                    height={m.height}
                    sizes="(min-width: 1024px) 720px, 100vw"
                    className="h-auto w-full rounded-xl border border-border"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- size unknown (preview of an unsaved picture)
                  <img src={`/media/${b.id}`} alt={b.alt} loading="lazy" className="h-auto w-full rounded-xl border border-border" />
                )}
                {b.caption ? <figcaption className="mt-2 text-center text-sm text-muted">{b.caption}</figcaption> : null}
              </figure>
            );
          }
          default:
            return (
              <p key={i} className={`${className ?? ""}${gap}`}>
                <Lines lines={b.lines} />
              </p>
            );
        }
      })}
    </>
  );
}
