"""Create tool listings from candidates (shared by admin approval and the decision engine)."""

from __future__ import annotations

import re
import unicodedata
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models.candidate import Candidate
from app.db.models.constants import CATEGORY_SLUGS, PRICE_TYPES
from app.db.models.tool import Tool
from app.services.same_tool import dedupe_key, find_duplicate_tool
from app.sources.url_normalize import normalize_website_url, strip_tracking


class PublishError(ValueError):
    """Raised when a listing cannot be created (bad fields or duplicate)."""


class DuplicateToolError(PublishError):
    """The same tool is already listed (or was listed and removed); it is never added twice."""

    def __init__(self, existing_name: str):
        super().__init__(f"Duplicate of existing listing '{existing_name}'")
        self.existing_name = existing_name


def slugify(text: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")
    return slug[:80] or "tool"


def unique_slug(session: Session, name: str) -> str:
    base = slugify(name)
    slug, n = base, 2
    while session.query(Tool.id).filter(Tool.slug == slug).first() is not None:
        slug = f"{base}-{n}"
        n += 1
    return slug


def create_tool_from_candidate(
    session: Session,
    cand: Candidate,
    *,
    name: str,
    category: str,
    description: str,
    price_type: str | None = "unknown",
    tags: list[str] | None = None,
    status: str = "published",
) -> Tool:
    """Insert a Tool for `cand` and link them. Caller commits."""
    if category not in CATEGORY_SLUGS:
        raise PublishError(f"category must be one of {', '.join(CATEGORY_SLUGS)}")
    if price_type and price_type not in PRICE_TYPES:
        raise PublishError(f"price_type must be one of {', '.join(PRICE_TYPES)}")
    if not name.strip() or not description.strip():
        raise PublishError("name and description are required")
    if cand.tool_id is not None:
        raise PublishError("candidate already has a tool")
    canonical = normalize_website_url(cand.website_url) or cand.website_url_normalized
    dup = find_duplicate_tool(session, cand.website_url, name) or find_duplicate_tool(
        session, cand.website_url, cand.name
    )
    if dup is not None:
        raise DuplicateToolError(dup.name)

    tool = Tool(
        name=name.strip()[:512],
        slug=unique_slug(session, name),
        website_url=strip_tracking(cand.website_url),
        website_url_normalized=canonical,
        dedupe_key=dedupe_key(cand.website_url),
        category=category,
        price_type=price_type,
        tags=[t.strip() for t in (tags or []) if t.strip()][:10],
        description=description.strip(),
        status=status,
        trust_score=cand.trust_score,
        trust_breakdown=cand.trust_breakdown,
        embedding=cand.embedding,
        source_id=cand.source_id,
        published_at=datetime.now(timezone.utc) if status == "published" else None,
        listed_at=cand.listed_at or cand.found_at,
    )
    # The database has the final say (unique dedupe_key), e.g. when two workers race.
    try:
        with session.begin_nested():
            session.add(tool)
            session.flush()
    except IntegrityError as exc:
        if "dedupe_key" in str(exc.orig) or "website_url_normalized" in str(exc.orig):
            raise DuplicateToolError(cand.name) from exc
        raise
    cand.tool_id = tool.id
    cand.status = status
    return tool
