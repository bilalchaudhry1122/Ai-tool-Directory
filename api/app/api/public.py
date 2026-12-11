"""Public read-only API for the website. Only ever returns published tools."""

from __future__ import annotations

import re
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import Integer, func, or_, select, true
from sqlalchemy.orm import Query as OrmQuery
from sqlalchemy.orm import Session

from app.db.models.constants import CATEGORY_SLUGS, PRICE_TYPES
from app.db.models.tool import Tool
from app.db.session import get_session
from app.services.settings_store import get_value

router = APIRouter(prefix="/public", tags=["public"])

PUBLISHED = Tool.status == "published"
# GitHub repositories get their own section on the site; everything else is a "tool".
IS_REPO = func.coalesce(Tool.dedupe_key, "").like("github.com/%")
KIND_PATTERN = "^(all|tool|repo)$"
REPO_STARS = Tool.trust_breakdown["repo"]["stars"].astext.cast(Integer)
FREE_PRICES = ("free", "freemium", "open-source")


def is_repo(t: Tool) -> bool:
    return (t.dedupe_key or "").startswith("github.com/")


def by_kind(query: OrmQuery, kind: str) -> OrmQuery:
    if kind == "repo":
        return query.filter(IS_REPO)
    if kind == "tool":
        return query.filter(~IS_REPO)
    return query


def repo_facts(t: Tool, *, full: bool = False) -> dict | None:
    """Stars, language, license ... for a repo (kept fresh by the weekly re-check)."""
    meta = (t.trust_breakdown or {}).get("repo") if is_repo(t) else None
    if not meta:
        return None
    keys = ["full_name", "owner", "avatar_url", "stars", "forks", "language", "license",
            "pushed_at", "archived"] + (["topics", "created_at"] if full else [])
    return {k: meta.get(k) for k in keys}


def trust_level(score: float | None) -> str:
    if score is None:
        return "unchecked"
    return "high" if score >= 80 else "medium" if score >= 65 else "low"


# The checks behind the trust score that a listing page may show (services/trust.py).
TRUST_SIGNALS = ("https", "reachable", "content", "domain_age", "github_repo", "safe_browsing")
_SKIPPED = {"robots_disallowed": "robots", "not configured": "not_configured"}


def trust_signals(t: Tool) -> list[dict]:
    """Each website check and its result (0-1, or None = not checked), without internal details."""
    out = []
    for sig in (t.trust_breakdown or {}).get("signals") or []:
        name = sig.get("name")
        if name not in TRUST_SIGNALS:
            continue
        score = sig.get("score")
        detail = str(sig.get("detail") or "")
        item: dict = {"name": name, "score": None if score is None else round(float(score), 2)}
        number = re.match(r"(\d+)", detail)
        if name == "domain_age" and number:
            item["days"] = int(number.group(1))  # age when it was checked
        if name == "github_repo" and number:
            item["stars"] = int(number.group(1))
        if score is None:
            item["skipped"] = _SKIPPED.get(detail, "unknown")
        out.append(item)
    return out


_BAR: dict = {"value": None, "until": 0.0}


def publish_bar(session: Session) -> float:
    """The trust score a tool needs to be published automatically (Settings), cached 5 minutes:
    the database is far away and this changes rarely."""
    now = time.monotonic()
    if _BAR["value"] is None or now > _BAR["until"]:
        _BAR["value"] = float(get_value(session, "auto_publish_min_trust"))
        _BAR["until"] = now + 300
    return _BAR["value"]


def newest_first():
    """Newest listing on top: the date the source listed the tool, else when we published it."""
    return func.coalesce(Tool.listed_at, Tool.published_at).desc().nullslast()


def tool_card(t: Tool) -> dict:
    details = t.details or {}
    repo = repo_facts(t)
    return {
        "kind": "repo" if is_repo(t) else "tool",
        "repo": repo,
        # A repo's picture is its owner's GitHub avatar (every repo shares GitHub's own icon).
        "logo_url": (repo or {}).get("avatar_url") or details.get("logo_url"),
        "image_url": details.get("image_url"),
        "slug": t.slug,
        "name": t.name,
        "tagline": t.tagline,
        "category": t.category,
        "price_type": t.price_type,
        "tags": t.tags or [],
        "trust": trust_level(t.trust_score),
        "published_at": t.published_at.isoformat() if t.published_at else None,
        "listed_at": (t.listed_at or t.published_at).isoformat() if (t.listed_at or t.published_at) else None,
        "website_url": t.website_url,
    }


def tool_full(t: Tool) -> dict:
    details = t.details or {}
    return tool_card(t) | {
        "description": t.description,
        "trust_score": t.trust_score,
        "updated_at": t.updated_at.isoformat() if t.updated_at else None,
        "key_features": details.get("key_features", []),
        "use_cases": details.get("use_cases", []),
        "audience": details.get("audience", []),
        "faq": details.get("faq", []),
        "pricing_summary": details.get("pricing_summary"),
        "source_name": details.get("source_name"),
        "repo": repo_facts(t, full=True),
    }


@router.get("/stats")
def stats(
    kind: str = Query(default="all", pattern=KIND_PATTERN), session: Session = Depends(get_session)
) -> dict:
    """Counts for one section (kind=tool | repo) or the whole site; tools/repos totals always."""
    # One round trip: every number is a filtered count over the published rows, per category.
    # (The database is far away; each separate query costs a noticeable fraction of a second.)
    now = datetime.now(timezone.utc)
    in_kind = {"repo": IS_REPO, "tool": ~IS_REPO}.get(kind, true())
    rows = (
        session.query(
            Tool.category,
            func.count().label("all_"),
            func.count().filter(IS_REPO).label("repos"),
            func.count().filter(in_kind).label("total"),
            func.count().filter(in_kind, Tool.price_type.in_(FREE_PRICES)).label("free"),
            func.count().filter(in_kind, Tool.published_at >= now - timedelta(days=1)).label("today"),
            func.count().filter(in_kind, Tool.published_at >= now - timedelta(days=7)).label("week"),
            func.max(Tool.published_at).filter(in_kind).label("last"),
        )
        .filter(PUBLISHED)
        .group_by(Tool.category)
        .all()
    )
    last = max((r.last for r in rows if r.last), default=None)
    repos = sum(r.repos for r in rows)
    return {
        "tools": sum(r.all_ for r in rows) - repos,
        "repos": repos,
        "total": sum(r.total for r in rows),
        "free_to_try": sum(r.free for r in rows),
        "added_today": sum(r.today for r in rows),
        "added_week": sum(r.week for r in rows),
        "last_published_at": last.isoformat() if last else None,
        "categories": {slug: next((r.total for r in rows if r.category == slug), 0) for slug in CATEGORY_SLUGS},
    }


@router.get("/tools")
def list_tools(
    q: str | None = Query(default=None, max_length=80),
    category: str | None = None,
    price: str | None = None,
    sort: str = Query(default="new", pattern="^(new|name|stars)$"),
    kind: str = Query(default="all", pattern=KIND_PATTERN),
    limit: int = Query(default=24, ge=1, le=48),
    offset: int = Query(default=0, ge=0, le=10000),
    session: Session = Depends(get_session),
) -> dict:
    query = by_kind(session.query(Tool).filter(PUBLISHED), kind)
    if category:
        if category not in CATEGORY_SLUGS:
            raise HTTPException(404, "Unknown category")
        query = query.filter(Tool.category == category)
    if price:  # one or more, comma-separated: "free,open-source"
        prices = [p for p in price.split(",") if p]
        if not prices or any(p not in PRICE_TYPES for p in prices):
            raise HTTPException(422, "Unknown price type")
        query = query.filter(Tool.price_type.in_(prices))
    # Every word must appear somewhere (name, tagline or description).
    for word in (q or "").split()[:6]:
        like = f"%{word.replace('%', '').replace('_', '')}%"
        if like != "%%":
            query = query.filter(or_(Tool.name.ilike(like), Tool.tagline.ilike(like),
                                     Tool.description.ilike(like)))
    orders = {
        "new": [newest_first()],
        "name": [func.lower(Tool.name)],
        "stars": [REPO_STARS.desc().nullslast(), newest_first()],  # most-starred repos first
    }[sort]
    # The total comes back with the rows (one round trip instead of two).
    rows = (
        query.add_columns(func.count().over().label("total"))
        .order_by(*orders, Tool.id).offset(offset).limit(limit).all()
    )
    total = rows[0].total if rows else (query.count() if offset else 0)
    return {"total": total, "items": [tool_card(r[0]) for r in rows]}


@router.get("/tools/{slug}")
def get_tool(slug: str, session: Session = Depends(get_session)) -> dict:
    tool = session.query(Tool).filter(PUBLISHED, Tool.slug == slug).one_or_none()
    if tool is None:
        raise HTTPException(404, "Tool not found")
    same_cat = by_kind(session.query(Tool).filter(
        PUBLISHED, Tool.id != tool.id, Tool.category == tool.category
    ), "repo" if is_repo(tool) else "tool")  # repos suggest repos, tools suggest tools
    # Most similar first (by meaning) when this tool has search data, then the newest; worked
    # out inside the database, so the search data never travels over the network.
    own = select(Tool.embedding).where(Tool.id == tool.id).scalar_subquery()
    alts = (
        same_cat.order_by(
            Tool.embedding.cosine_distance(own).asc().nullslast(),
            newest_first(),
        )
        .limit(4)
        .all()
    )
    return tool_full(tool) | {
        "alternatives": [tool_card(t) for t in alts],
        "trust_signals": trust_signals(tool),
        "publish_bar": publish_bar(session),
    }


@router.get("/category-samples")
def category_samples(
    n: int = Query(default=3, ge=1, le=6),
    kind: str = Query(default="all", pattern=KIND_PATTERN),
    session: Session = Depends(get_session),
) -> dict:
    """The newest few tools in every category (for the home page category hub). One query."""
    rank = func.row_number().over(partition_by=Tool.category, order_by=(newest_first(), Tool.id))
    ranked = by_kind(session.query(Tool.id, rank.label("rank")).filter(PUBLISHED), kind).subquery()
    rows = (
        session.query(Tool)
        .join(ranked, ranked.c.id == Tool.id)
        .filter(ranked.c.rank <= n)
        .order_by(Tool.category, ranked.c.rank)
        .all()
    )
    out: dict[str, list[dict]] = {slug: [] for slug in CATEGORY_SLUGS}
    for t in rows:
        out.setdefault(t.category, []).append(tool_card(t))
    return out


@router.get("/slugs")
def slugs(session: Session = Depends(get_session)) -> dict:
    rows = session.query(Tool.slug, Tool.updated_at, IS_REPO).filter(PUBLISHED).limit(50000).all()
    return {"items": [
        {"slug": s, "kind": "repo" if repo else "tool", "updated_at": u.isoformat() if u else None}
        for s, u, repo in rows
    ]}
