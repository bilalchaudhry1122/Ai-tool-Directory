"""Blog editor: the checks a post goes through when the admin saves it (pure, no database).

The robot writes a draft; the admin edits the text and SEO fields, then publishes. The post keeps
its structure (intro, sections, takeaway, questions) so the site's article layouts still work.
News sections may only cite the post's own sources; guide sections only the post's own tools.
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
URL_RE = re.compile(r"^https?://[^\s/$.?#][^\s]*$", re.IGNORECASE)
MAX_SECTIONS = 20
MAX_QUESTIONS = 12
MAX_TAGS = 10
MAX_RELATED = 4


class EditPoint(BaseModel):
    heading: str = Field(default="", max_length=200)
    body: str = Field(default="", max_length=10_000)
    sources: list[int] = Field(default_factory=list, max_length=20)
    tools: list[str] = Field(default_factory=list, max_length=10)


class EditQuestion(BaseModel):
    question: str = Field(default="", max_length=300)
    answer: str = Field(default="", max_length=3_000)


class EditContent(BaseModel):
    intro: str = Field(default="", max_length=5_000)
    points: list[EditPoint] = Field(default_factory=list, max_length=MAX_SECTIONS)
    takeaway: str = Field(default="", max_length=5_000)
    faq: list[EditQuestion] = Field(default_factory=list, max_length=MAX_QUESTIONS)


class PostEdit(BaseModel):
    title: str = Field(max_length=200)
    summary: str = Field(default="", max_length=600)
    slug: str = Field(max_length=120)
    seo_title: str = Field(default="", max_length=120)
    meta_description: str = Field(default="", max_length=320)
    focus_keyword: str = Field(default="", max_length=80)
    # Extra search phrases, checked like the focus keyword (Yoast "related keyphrases").
    related_keywords: list[str] = Field(default_factory=list, max_length=MAX_RELATED)
    content: EditContent
    # Post settings (WordPress sidebar)
    keyword_id: str | None = None  # category: one of the topics of the post's kind
    tags: list[str] = Field(default_factory=list, max_length=MAX_TAGS)
    author_name: str = Field(default="", max_length=80)
    featured_image_id: str | None = None
    pinned: bool = False
    # The date shown on the post. In the future + publish = scheduled. None = keep / now.
    published_at: datetime | None = None
    # Social (Facebook, X, LinkedIn, chat apps); empty = SEO title / meta description / featured image
    og_title: str = Field(default="", max_length=120)
    og_description: str = Field(default="", max_length=320)
    og_image_id: str | None = None
    # Advanced SEO
    noindex: bool = False
    nofollow: bool = False
    canonical_url: str = Field(default="", max_length=500)
    breadcrumb_title: str = Field(default="", max_length=120)
    schema_type: Literal["", "Article", "BlogPosting", "NewsArticle"] = ""
    cornerstone: bool = False
    # None = keep the status; "published" = publish / update live (or schedule, for a future date);
    # "draft" = take off the site.
    status: Literal["draft", "published"] | None = None


class EditError(ValueError):
    """A message the admin sees next to the Save button."""


def clean_edit(body: PostEdit, *, kind: str, source_numbers: set[int], tool_slugs: list[str],
               publishing: bool) -> dict:
    """Return the cleaned fields to store, or raise EditError with a plain-language reason."""
    title = body.title.strip()
    if not title:
        raise EditError("The post needs a title.")
    slug = body.slug.strip().lower()
    if not SLUG_RE.fullmatch(slug):
        raise EditError("The web address may only use lowercase letters, numbers and single dashes "
                        "(for example best-ai-voice-tools).")

    allowed_tools = set(tool_slugs)
    points = []
    for p in body.content.points:
        heading, text = p.heading.strip(), p.body.strip()
        if not heading and not text:
            continue  # an empty section the admin added and left blank
        point: dict = {"heading": heading, "body": text}
        if kind == "guide":
            point["tools"] = [t for t in dict.fromkeys(p.tools) if t in allowed_tools][:3]
        else:
            point["sources"] = [n for n in dict.fromkeys(p.sources) if n in source_numbers]
        points.append(point)
    faq = [{"question": q.question.strip(), "answer": q.answer.strip()}
           for q in body.content.faq if q.question.strip() and q.answer.strip()]

    if publishing:
        if not any(p["body"] for p in points):
            raise EditError("A post needs at least one section with text before it can go live.")
        if any(not p["heading"] for p in points):
            raise EditError("Every section needs a heading before the post can go live.")

    canonical = body.canonical_url.strip()
    if canonical and not URL_RE.fullmatch(canonical):
        raise EditError("The canonical URL must be a full web address starting with https:// "
                        "(or leave it empty).")
    focus = _one_line(body.focus_keyword)

    return {
        "title": title,
        "summary": body.summary.strip(),
        "slug": slug,
        "seo_title": body.seo_title.strip() or None,
        "meta_description": body.meta_description.strip() or None,
        "focus_keyword": focus or None,
        "related_keywords": _phrases(body.related_keywords, MAX_RELATED, 80, skip={focus.lower()}),
        "content": {"intro": body.content.intro.strip(), "points": points,
                    "takeaway": body.content.takeaway.strip(), "faq": faq},
        "tags": [t.lower() for t in _phrases(body.tags, MAX_TAGS, 40)],
        "author_name": _one_line(body.author_name) or None,
        "featured_image_id": _media_id(body.featured_image_id, "featured image"),
        "pinned": body.pinned,
        "og_title": body.og_title.strip() or None,
        "og_description": body.og_description.strip() or None,
        "og_image_id": _media_id(body.og_image_id, "social image"),
        "noindex": body.noindex,
        "nofollow": body.nofollow,
        "canonical_url": canonical or None,
        "breadcrumb_title": _one_line(body.breadcrumb_title) or None,
        "schema_type": body.schema_type or None,
        "cornerstone": body.cornerstone,
    }


def _one_line(text: str) -> str:
    return " ".join(text.split())


def _phrases(items: list[str], limit: int, max_len: int, skip: set[str] | None = None) -> list[str]:
    """Cleaned, de-duplicated (ignoring case) short phrases: tags, related keywords."""
    out: list[str] = []
    seen = set(skip or ()) - {""}
    for raw in items:
        phrase = _one_line(raw)[:max_len].strip()
        if phrase and phrase.lower() not in seen:
            seen.add(phrase.lower())
            out.append(phrase)
    return out[:limit]


def _media_id(value: str | None, what: str) -> uuid.UUID | None:
    if not value:
        return None
    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise EditError(f"The {what} could not be found. Choose it again.") from exc


def as_utc(value: datetime) -> datetime:
    """A date from the editor; one without a time zone is taken as UTC."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def changed_fields(post_values: dict, new_values: dict) -> list[str]:
    """Names of the fields the admin actually changed (for the activity log)."""
    return sorted(k for k, v in new_values.items() if post_values.get(k) != v)
