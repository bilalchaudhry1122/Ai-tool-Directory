"""Automatic SEO for blog posts (the robots, and the editor's "Auto SEO" button).

Fills in what the editor's SEO checklist scores (website/src/lib/seo-check.ts): focus keyphrase,
SEO title, meta description, web address, related keyphrases, tags and links to our own pages.

Pure: no database and no AI. The AI only *suggests* these fields; every suggestion is checked here
against the same limits the editor scores, and a fallback is built from the post's own words when a
suggestion does not fit. Nothing is invented: titles and descriptions come from the AI's suggestion
or the post itself, and links only point to our own tool and category pages.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

SITE_SUFFIX = " · AI Tools Directory"   # added to every page title (website app/layout.tsx)
TITLE_MAX = 60 - len(SITE_SUFFIX)       # 39: the title Google shows stays within 60 characters
TITLE_OK = 70 - len(SITE_SUFFIX)        # 49: up to 70 is "OK" in the checklist
TITLE_MIN = 30 - len(SITE_SUFFIX)       # 9
DESC_MIN, DESC_MAX = 120, 160
DESC_OK_MIN, DESC_OK_MAX = 70, 200
SLUG_MAX = 56                           # under the checklist's 60, with room for "-2"
MAX_RELATED = 4                         # the editor's limit
MAX_TAGS = 6
INTERNAL_TARGET = 3                     # links to our own pages (the checklist wants 2 or more)
MAX_ADDED_LINKS = 3

# Topic words -> our tool category (first match wins). Also used by the guide robot.
CATEGORY_STEMS = [
    (r"\b(video|film|animat)", "video"),
    (r"\b(cod|program|develop)", "coding"),
    (r"\b(image|photo|art\b|design|logo|avatar)", "image-generation"),
    (r"\b(audio|voice|music|speech|podcast)", "audio"),
    (r"\b(writ|copy|essay|content)", "writing"),
    (r"\b(market|seo\b|ads?\b|social)", "marketing"),
    (r"\b(financ|money|trading|invest|account)", "finance"),
    (r"\b(chat|assistant|bot)", "chatbots"),
    (r"\b(agent|automat|productiv|workflow)", "productivity"),
]

GENERIC_WORDS = {"ai", "free", "best", "top", "new", "tool", "tools"}
STOP_WORDS = {
    "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "for", "with", "from", "by", "at",
    "as", "is", "are", "was", "were", "be", "its", "it", "this", "that", "these", "those", "your",
    "you", "our", "we", "s", "into", "than", "then", "so", "via", "vs",
}


def topic_category(topic: str) -> str | None:
    """'AI coding assistants' -> 'coding'; None when no category fits."""
    for pattern, cat in CATEGORY_STEMS:
        if re.search(pattern, topic, re.I):
            return cat
    return None


# ---- text helpers (the same rules as the editor's checklist) ------------------------------

_IMAGE = re.compile(r"!\[[^\]\n]*\]\([^)\s]+\)(?:\s+\"[^\"\n]*\")?")
_LINK = re.compile(r"\[([^\]\n]+)\]\(([^)\s]+)\)")
_BOLD = re.compile(r"\*\*([^*\n]+)\*\*")
_ITALIC = re.compile(r"\*([^*\s][^*\n]*?)\*")
_LINE_MARK = re.compile(r"^\s*(?:#{1,6}|[-*•]|\d{1,3}[.)]|>)\s+", re.M)
_HEADING_LINE = re.compile(r"^#{1,6}\s+(.+)$", re.M)
_SENTENCE_END = re.compile(r"(?<=[.!?])\s+(?=[\"“(\[]?[A-Z0-9])")


def one_line(text: str | None) -> str:
    return " ".join((text or "").split())


def plain(text: str | None) -> str:
    """The words a reader sees: formatting marks, pictures and link addresses removed."""
    t = _IMAGE.sub("", text or "")
    t = _LINK.sub(r"\1", t)
    t = _BOLD.sub(r"\1", t)
    t = _ITALIC.sub(r"\1", t)
    return one_line(_LINE_MARK.sub("", t))


def norm(text: str) -> str:
    """Lowercase words with single spaces, padded: ' ai video tools '."""
    t = re.sub(r"[’'`]", "", (text or "").lower())
    return f" {re.sub(r'[^a-z0-9]+', ' ', t).strip()} "


def has_keyword(text: str, keyword: str) -> bool:
    k = norm(keyword).strip()
    return bool(k) and f" {k} " in norm(text)


def count_keyword(text: str, keyword: str) -> int:
    k = f" {norm(keyword).strip()} "
    if not k.strip():
        return 0
    t, n, i = norm(text), 0, norm(text).find(k)
    while i != -1:
        n += 1
        i = t.find(k, i + len(k) - 1)
    return n


def starts_with(text: str, keyword: str) -> bool:
    k = norm(keyword).strip()
    return bool(k) and norm(text).startswith(f" {k} ")


def body_parts(content: dict) -> list[str]:
    """Every piece of reading text (as the checklist counts words and keyword uses)."""
    return [content.get("intro") or "", *[p.get("body") or "" for p in content.get("points") or []],
            content.get("takeaway") or "", *[q.get("answer") or "" for q in content.get("faq") or []]]


def headings(content: dict) -> list[str]:
    out = [p.get("heading") or "" for p in content.get("points") or []]
    out += [q.get("question") or "" for q in content.get("faq") or []]
    for part in body_parts(content):
        out += _HEADING_LINE.findall(part)
    return [plain(h) for h in out if h]


def sentences(text: str) -> list[str]:
    return [s.strip() for s in _SENTENCE_END.split(plain(text)) if s.strip()]


def slugify(text: str) -> str:
    t = re.sub(r"[’'`]", "", (text or "").lower())
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def _words(text: str) -> int:
    return len(text.split())


def _cut_words(text: str, limit: int, *, ellipsis: bool = False) -> str:
    """At most `limit` characters, cut between words, no dangling 'and'/'of' or punctuation."""
    text = one_line(text)
    if len(text) <= limit:
        return text
    room = limit - (1 if ellipsis else 0)
    words: list[str] = []
    for w in text.split(" "):
        if len(" ".join([*words, w])) > room:
            break
        words.append(w)
    while words and words[-1].lower().strip(",;:–—-") in STOP_WORDS | {""}:
        words.pop()
    out = " ".join(words).rstrip(",;:–—- ")
    return f"{out}…" if ellipsis and out else out


def _natural_head(text: str) -> str | None:
    """The part of a headline before its first break (colon, dash, comma)."""
    m = re.search(r":\s|\s[-–—]\s|,\s", text)
    return text[: m.start()].strip() if m else None


# ---- the fields ---------------------------------------------------------------------------

def choose_keyphrase(candidates: list[str], *, title: str, content: dict, taken: set[str],
                     topic: str = "", trusted: tuple[str, ...] = ()) -> str:
    """The best search phrase among the AI's suggestion and the topic (and their singular/plural):
    in the title and intro, used often enough, and not already the focus of another post.
    The topic and the admin's own choice (`trusted`) may be 1-6 words; the AI's ideas 2-4 words,
    as a search phrase is short (a headline is not a keyphrase). The topic without its generic
    words ('AI chatbots' -> 'chatbots') is a last resort, for a post that never uses the topic."""
    own = {norm(x) for x in (topic, *trusted) if x}
    pool: list[tuple[str, int]] = []  # (phrase, penalty)

    def add(raw: str, penalty: int, low: int, high: int) -> None:
        c = one_line(raw)[:80].strip(" .,:;\"'")
        if not c or not norm(c).strip() or not low <= _words(c) <= high:
            return  # one word ("AI") is too broad, five or more is a headline
        last = c.split()[-1]
        other = c[: -len(last)] + (last[:-1] if last.lower().endswith("s") else f"{last}s")
        for v in (c, other):
            if norm(v) not in {norm(x) for x, _ in pool}:
                pool.append((v, penalty))

    for raw in candidates:
        add(raw, 0, *((1, 6) if norm(raw) in own else (2, 4)))
    core = " ".join(w for w in one_line(topic).split() if w.lower() not in GENERIC_WORDS)
    if core and norm(core) != norm(topic):
        add(core, 5, 1, 4)  # only wins when the post hardly uses the full topic
    if not pool:
        return one_line(topic)[:80]
    body = " ".join(plain(x) for x in body_parts(content))
    words = max(1, _words(body))
    intro = plain(content.get("intro"))
    heads = headings(content)
    taken_norm = {norm(t) for t in taken}

    def score(c: str, penalty: int) -> int:
        density = count_keyword(body, c) * 100 / words
        return ((4 if has_keyword(title, c) else 0) + (3 if has_keyword(intro, c) else 0)
                + (1 if any(has_keyword(h, c) for h in heads) else 0)
                + (2 if 0.5 <= density <= 3 else 1 if density > 0 else 0)
                + (1 if norm(c) not in taken_norm else 0) - penalty)

    return max(enumerate(pool), key=lambda ic: (score(*ic[1]), -ic[0]))[1][0]


def _clean_title(text: str | None) -> str:
    return one_line(text).strip(" \"'“”").rstrip(" .;:,–—-")


def _expand_keyword(title: str, kw: str) -> str | None:
    """'Coding agents get new apps' + 'AI coding agents' -> 'AI coding agents get new apps'."""
    if has_keyword(title, kw):
        return None
    kw_words = kw.split()
    for j in range(1, len(kw_words)):
        tail = kw_words[j:]
        if all(w.lower() == "ai" for w in tail):
            break
        lead = title.split()[: len(tail)]
        if [norm(w).strip() for w in lead] == [norm(w).strip() for w in tail]:
            rest = title.split()[len(tail):]
            return " ".join([kw, *rest])
    return None


def make_seo_title(kw: str, *, suggested: str | None, title: str) -> str:
    """At most 39 characters (60 with the site name), starting with the keyphrase when possible.
    Prefers whole, readable titles (even if Google shortens them) over a cut-down headline."""
    t = _clean_title(title)
    whole: list[str] = []
    for base in (_clean_title(suggested), t, _expand_keyword(t, kw) or ""):
        if base:
            whole.append(base)
            head = _natural_head(base)
            if head and len(head) >= TITLE_MIN:
                whole.append(head)

    def score(text: str) -> int:
        n = len(text)
        size = 2 if TITLE_MIN <= n <= TITLE_MAX else 1 if n <= TITLE_OK else 0
        return size + (2 if starts_with(text, kw) else 1 if has_keyword(text, kw) else 0)

    def best(options: list[str]) -> str:
        return max(enumerate(options), key=lambda io: (score(io[1]), -io[0]))[1]

    with_kw = [x for x in whole if has_keyword(x, kw)]
    if with_kw:
        return best(with_kw)
    if t and kw:  # no whole headline has the keyphrase: put it in front of the headline's first part
        base = _natural_head(t) or t
        built = base if starts_with(base, kw) else f"{kw[:1].upper()}{kw[1:]}: {base}"
        built = _cut_words(built, TITLE_OK)  # up to 49 (70 with the site name) keeps more of the meaning
        if has_keyword(built, kw):
            return built
    return best(whole) if whole else ""


def make_meta_description(kw: str, *, suggested: str | None, summary: str, intro: str) -> str:
    """120-160 characters, a plain sentence that includes the keyphrase."""
    opening = sentences(intro)
    texts = [plain(suggested), plain(summary)]
    if opening:
        texts += [f"{plain(summary)} {opening[0]}".strip(), " ".join(opening[:2]), opening[0]]
    options: list[tuple[str, int]] = []
    for text in dict.fromkeys(x for x in texts if x):
        options.append((text, 0))
        if len(text) > DESC_MAX:
            fitted = ""
            for s in sentences(text):  # whole sentences that fit
                if len(f"{fitted} {s}".strip()) > DESC_MAX:
                    break
                fitted = f"{fitted} {s}".strip()
            if fitted:
                options.append((fitted, 0))
            options.append((_cut_words(text, DESC_MAX, ellipsis=True), 1))

    def score(o: tuple[str, int]) -> int:
        text, penalty = o
        n = len(text)
        size = 2 if DESC_MIN <= n <= DESC_MAX else 1 if DESC_OK_MIN <= n <= DESC_OK_MAX else 0
        return size + (2 if has_keyword(text, kw) else 0) - penalty

    if not options:
        return ""
    return max(enumerate(options), key=lambda io: (score(io[1]), -io[0]))[1][0]


def make_slug(kw: str, title: str) -> str:
    """Web address from the title: no filler words, keyphrase included, at most 56 characters."""
    kw_words = [w for w in slugify(kw).split("-") if w]
    words = [w for w in slugify(title).split("-") if w and (w in kw_words or w not in STOP_WORDS)]

    def fit(ws: list[str]) -> list[str]:
        out: list[str] = []
        for w in ws:
            if len("-".join([*out, w])) > SLUG_MAX:
                break
            out.append(w)
        return out

    chosen = fit(words)
    if kw_words and not all(k in chosen for k in kw_words):
        chosen = fit(kw_words + [w for w in words if w not in kw_words])
    return "-".join(chosen) or "post"


def pick_related(suggested: list[str], *, focus: str, topic: str, text: str) -> list[str]:
    """Up to 4 other search phrases, kept only if the post really uses them."""
    out: list[str] = []
    seen = {norm(focus)}
    for raw in [*suggested, topic]:
        r = one_line(raw)[:80].strip(" .,:;\"'")
        if not r or norm(r) in seen or not 1 <= _words(r) <= 6 or not has_keyword(text, r):
            continue
        seen.add(norm(r))
        out.append(r)
    return out[:MAX_RELATED]


def pick_tags(suggested: list[str], *, fallback: str) -> list[str]:
    """Short lowercase tags; 'ai writing tool' and 'ai writing tools' count as one."""
    out: list[str] = []
    seen: set[str] = set()
    for raw in [*suggested, fallback]:
        t = one_line(raw).lower().lstrip("#").strip(" .,:;\"'")[:40]
        key = " ".join(w.rstrip("s") for w in norm(t).split())
        if t and key not in seen and not set(t.split()) <= STOP_WORDS and _words(t) <= 4:
            seen.add(key)
            out.append(t)
    return out[:MAX_TAGS] if suggested else out[:1]


# ---- links to our own pages ---------------------------------------------------------------

def _protected(text: str) -> list[tuple[int, int]]:
    """Spans a new link must not touch: links, pictures, bold/italic text, heading lines."""
    spans = [m.span() for rx in (_IMAGE, _LINK, _BOLD, _ITALIC) for m in rx.finditer(text)]
    spans += [(m.start(), m.end()) for m in re.finditer(r"^#{1,6}\s+.*$", text, re.M)]
    return spans


def _link_first(text: str, pattern: re.Pattern, href: str, *, skip_sentence_start: bool) -> str | None:
    spans = _protected(text)
    for m in pattern.finditer(text):
        a, b = m.span()
        if any(a < e and b > s for s, e in spans):
            continue
        if skip_sentence_start and re.search(r"(^|[.!?]\s+|\n)$", text[:a]):
            continue  # a one-word name starting a sentence may just be an ordinary word
        return f"{text[:a]}[{m.group(0)}]({href}){text[b:]}"
    return None


def count_internal_links(content: dict) -> int:
    return sum(1 for part in body_parts(content) for _, href in _LINK.findall(_IMAGE.sub("", part))
               if href.startswith("/") and not href.startswith("//"))


def add_internal_links(content: dict, *, tools: list[dict], category: str | None, anchors: list[str],
                       have: int) -> tuple[dict, list[str]]:
    """Link the first mention of our listed tools (and the topic, to its category page) in the text,
    until the post has INTERNAL_TARGET links to our own pages. Returns (content, what was linked)."""
    if have >= INTERNAL_TARGET:
        return content, []
    c = {**content, "points": [dict(p) for p in content.get("points") or []]}
    # Where a link may go, most natural place first: section text, takeaway, intro.
    slots: list[tuple[str, int | None]] = [("body", i) for i in range(len(c["points"]))]
    slots += [("takeaway", None), ("intro", None)]

    def get(slot):
        key, i = slot
        return c["points"][i].get(key) or "" if i is not None else c.get(key) or ""

    def put(slot, value):
        key, i = slot
        if i is not None:
            c["points"][i][key] = value
        else:
            c[key] = value

    linked: list[str] = []
    jobs: list[tuple[str, re.Pattern, str, bool]] = []
    if category and not any(f"(/categories/{category})" in get(s) for s in slots):
        for a in dict.fromkeys(a for a in anchors if a and a.strip()):
            words = [re.escape(w) for w in norm(a).split()]
            rx = re.compile(r"(?<![\w\[/])" + r"[\s\-]+".join(words) + r"(?![\w\]])", re.I)
            jobs.append((f"/categories/{category}", rx, f"the {category.replace('-', ' ')} category page", False))
    for t in tools:
        name, slug = one_line(t.get("name")), t.get("slug")
        if not slug or len(name) < 3 or f"(/tools/{slug})" in " ".join(get(s) for s in slots):
            continue
        rx = re.compile(r"(?<![\w\[/])" + re.escape(name) + r"(?![\w\]])")
        jobs.append((f"/tools/{slug}", rx, name, " " not in name))

    done_hrefs: set[str] = set()
    for href, rx, label, skip_start in jobs:
        if have + len(linked) >= INTERNAL_TARGET or len(linked) >= MAX_ADDED_LINKS:
            break
        if href in done_hrefs:
            continue
        # The topic link goes in the intro or takeaway; tool links anywhere in the reading text.
        order = [("intro", None), ("takeaway", None)] if href.startswith("/categories/") else slots
        for slot in order:
            new = _link_first(get(slot), rx, href, skip_sentence_start=skip_start)
            if new is not None:
                put(slot, new)
                done_hrefs.add(href)
                linked.append(label)
                break
    return c, linked


# ---- all of it ----------------------------------------------------------------------------

@dataclass
class SeoResult:
    focus_keyword: str
    seo_title: str
    meta_description: str
    slug: str
    related_keywords: list[str]
    tags: list[str]
    content: dict
    notes: list[str] = field(default_factory=list)


def auto_seo(*, topic: str, title: str, summary: str, content: dict, suggestions: dict | None = None,
             tools: list[dict] | None = None, tool_count: int = 0, taken: set[str] | None = None,
             current_focus: str = "") -> SeoResult:
    """Every SEO field for a post. `suggestions` are the AI's (focus_keyphrase, seo_title,
    meta_description, related_keywords, tags); missing or unusable ones are built from the post."""
    s = suggestions or {}
    # The admin's own choice first, so a tie keeps it.
    kw = choose_keyphrase([current_focus, s.get("focus_keyphrase") or "", topic], title=title,
                          content=content, taken=taken or set(), topic=topic, trusted=(current_focus,))
    seo_title = make_seo_title(kw, suggested=s.get("seo_title"), title=title)
    meta = make_meta_description(kw, suggested=s.get("meta_description"), summary=summary,
                                 intro=content.get("intro") or "")
    slug = make_slug(kw, title)
    text = " ".join([seo_title, *(plain(x) for x in body_parts(content))])
    related = pick_related(list(s.get("related_keywords") or []), focus=kw, topic=topic, text=text)
    tags = pick_tags(list(s.get("tags") or []), fallback=kw)
    have = count_internal_links(content) + tool_count
    new_content, linked = add_internal_links(content, tools=tools or [], category=topic_category(topic),
                                             anchors=[kw, topic], have=have)

    notes = [f"Focus keyphrase: “{kw}”"]
    if kw and norm(kw) in {norm(t) for t in (taken or set())}:
        notes.append("Another post already uses this keyphrase (no better one fits this text)")
    notes.append(f"SEO title: {len(seo_title + SITE_SUFFIX)} characters with the site name"
                 + (", starts with the keyphrase" if starts_with(seo_title, kw) else ""))
    notes.append(f"Meta description: {len(meta)} characters"
                 + (", includes the keyphrase" if has_keyword(meta, kw) else ""))
    notes.append(f"Web address: /blog/{slug}")
    if related:
        notes.append(f"Related keyphrases: {', '.join(related)}")
    if tags:
        notes.append(f"Tags: {', '.join(tags)}")
    if linked:
        notes.append(f"Linked to our own pages: {', '.join(linked)}")
    return SeoResult(focus_keyword=kw, seo_title=seo_title, meta_description=meta, slug=slug,
                     related_keywords=related, tags=tags, content=new_content, notes=notes)
