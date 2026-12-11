import Form from "next/form";
import { SearchIcon } from "@/components/icons";

type Props = {
  initialQuery?: string;
  /** Other filters to keep when searching (e.g. category, price). */
  keep?: Record<string, string | undefined>;
  className?: string;
  /** "dark" for the hero, "light" on white pages. */
  tone?: "dark" | "light";
  placeholder?: string;
  /** Where results are shown; defaults to /tools. */
  action?: string;
};

/** Search form that navigates to /tools?q=… (works without JavaScript too). */
export function SearchField({
  initialQuery = "",
  keep = {},
  className = "",
  tone = "light",
  placeholder = "Search tools, e.g. video",
  action = "/tools",
}: Props) {
  const dark = tone === "dark";
  return (
    <Form
      action={action}
      role="search"
      className={`flex w-full items-center gap-2 rounded-2xl border p-1.5 ${
        dark ? "border-ink-line bg-ink-raised" : "border-border bg-surface"
      } focus-within:border-signal ${className}`}
    >
      <label className="sr-only" htmlFor={`tool-search-${tone}`}>
        Search tools
      </label>
      <SearchIcon className={`ml-2.5 h-5 w-5 shrink-0 ${dark ? "text-ink-muted" : "text-muted"}`} />
      <input
        id={`tool-search-${tone}`}
        name="q"
        type="search"
        defaultValue={initialQuery}
        placeholder={placeholder}
        className={`min-h-11 w-full flex-1 bg-transparent px-1 outline-none ${
          dark ? "text-white placeholder:text-ink-muted" : "text-foreground placeholder:text-muted/80"
        }`}
        autoComplete="off"
        maxLength={80}
      />
      {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <button
        type="submit"
        className="min-h-11 shrink-0 cursor-pointer rounded-xl bg-signal px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-signal-hover"
      >
        Search
      </button>
    </Form>
  );
}
