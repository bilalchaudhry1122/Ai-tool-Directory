"""Admin API (bearer-token protected). The website's server calls this; browsers never do."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import Date, cast, func, literal_column
from sqlalchemy.orm import Session

from app.api.admin_auth import require_admin
from app.api.public import is_repo
from app.db.models.activity_log import ActivityLog
from app.db.models.ai_call import AiCall
from app.db.models.candidate import Candidate
from app.db.models.constants import CATEGORY_SLUGS, PRICE_TYPES, TOOL_STATUSES
from app.db.models.pipeline_run import PipelineRun
from app.db.models.source import Source
from app.db.models.source_run import SourceRun
from app.db.models.tool import Tool
from app.db.session import get_session
from app.services import settings_store
from app.services.activity import log_activity
from app.services.publishing import PublishError, create_tool_from_candidate
from app.services.review_draft import draft_candidate
from app.services.trust import check_url, run_trust_checks
from app.sources.directory import SOURCE_TYPE as DIRECTORY_TYPE, directory_progress, poll_directory
from app.sources.url_normalize import normalize_website_url

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])

REMOVABLE = ("rejected", "removed")


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _get_or_404(session: Session, model, id_: str):
    try:
        obj = session.get(model, uuid.UUID(id_))
    except ValueError:
        obj = None
    if obj is None:
        raise HTTPException(404, f"{model.__name__} not found")
    return obj


def _candidate_dict(c: Candidate, *, detail: bool = False) -> dict:
    data = {
        "id": str(c.id),
        "name": c.name,
        "website_url": c.website_url,
        "status": c.status,
        "source": c.source.key if c.source else None,
        "trust_score": c.trust_score,
        "trust_status": c.trust_status,
        "robots_allowed": c.robots_allowed,
        "found_at": _iso(c.found_at),
        "listed_at": _iso(c.listed_at),
        "dedupe_key": c.dedupe_key,
        "trust_checked_at": _iso(c.trust_checked_at),
        "tool_id": str(c.tool_id) if c.tool_id else None,
        "pipeline_status": c.pipeline_status,
        "decision": c.decision,
    }
    if detail:
        data["raw_text"] = c.raw_text
        data["trust_breakdown"] = c.trust_breakdown
    return data


def _tool_dict(t: Tool) -> dict:
    return {
        "id": str(t.id),
        "slug": t.slug,
        "kind": "repo" if is_repo(t) else "tool",
        "name": t.name,
        "website_url": t.website_url,
        "category": t.category,
        "price_type": t.price_type,
        "tags": t.tags,
        "description": t.description,
        "tagline": t.tagline,
        "details": t.details,
        "status": t.status,
        "trust_score": t.trust_score,
        "published_at": _iso(t.published_at),
        "updated_at": _iso(t.updated_at),
    }


# ---- overview -------------------------------------------------------------------

@router.get("/overview")
def overview(session: Session = Depends(get_session)) -> dict:
    by_status = dict(session.query(Candidate.status, func.count()).group_by(Candidate.status).all())
    trust_expr = func.coalesce(Candidate.trust_status, literal_column("'unchecked'"))
    by_trust = dict(session.query(trust_expr, func.count()).group_by(trust_expr).all())
    tools = dict(session.query(Tool.status, func.count()).group_by(Tool.status).all())
    from app.services.llm import spent_today_and_month

    cost_today, cost_month = spent_today_and_month(session)
    pipe_expr = func.coalesce(Candidate.pipeline_status, literal_column("'waiting'"))
    by_pipeline = dict(session.query(pipe_expr, func.count()).group_by(pipe_expr).all())
    return {
        "candidates_by_pipeline": by_pipeline,
        "candidates_by_status": by_status,
        "candidates_by_trust": by_trust,
        "tools_by_status": tools,
        "needs_review": by_status.get("needs_review", 0),
        "ai_cost_today_usd": cost_today,
        "ai_cost_month_usd": cost_month,
        "settings": settings_store.get_all(session),
    }


# ---- candidates -----------------------------------------------------------------

@router.get("/candidates")
def list_candidates(
    status: str | None = None,
    trust_status: str | None = None,
    source: str | None = None,
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: Session = Depends(get_session),
) -> dict:
    query = session.query(Candidate)
    if status:
        query = query.filter(Candidate.status == status)
    if trust_status == "unchecked":
        query = query.filter(Candidate.trust_status.is_(None))
    elif trust_status:
        query = query.filter(Candidate.trust_status == trust_status)
    if source:
        query = query.join(Source).filter(Source.key == source)
    if q:
        like = f"%{q}%"
        query = query.filter(Candidate.name.ilike(like) | Candidate.website_url.ilike(like))
    total = query.count()
    rows = query.order_by(Candidate.found_at.desc()).offset(offset).limit(limit).all()
    return {"total": total, "items": [_candidate_dict(c) for c in rows]}


@router.get("/candidates/{candidate_id}")
def get_candidate(candidate_id: str, session: Session = Depends(get_session)) -> dict:
    return _candidate_dict(_get_or_404(session, Candidate, candidate_id), detail=True)


class ApproveIn(BaseModel):
    name: str | None = Field(default=None, max_length=512)
    category: str
    description: str = Field(min_length=20, max_length=2000)
    price_type: str = "unknown"
    tags: list[str] = Field(default_factory=list, max_length=10)
    tagline: str = Field(default="", max_length=200)


@router.post("/candidates/{candidate_id}/draft")
async def draft_listing(candidate_id: str, actor: str = Depends(require_admin)) -> dict:
    """Fill in the "write the listing yourself" form with the free AI, from the website's title and
    search description and the post where we found the tool. Publishes nothing."""
    try:
        uuid.UUID(candidate_id)
    except ValueError as exc:
        raise HTTPException(404, "Not found") from exc
    res = await draft_candidate(candidate_id)
    if res["status"] == "not_found":
        raise HTTPException(404, "Not found")
    return res


@router.post("/candidates/{candidate_id}/approve")
def approve_candidate(
    candidate_id: str,
    body: ApproveIn,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    cand = _get_or_404(session, Candidate, candidate_id)
    try:
        tool = create_tool_from_candidate(
            session,
            cand,
            name=body.name or cand.name,
            category=body.category,
            description=body.description,
            price_type=body.price_type,
            tags=body.tags,
        )
        if body.tagline.strip():
            tool.tagline = " ".join(body.tagline.split())
    except PublishError as exc:
        raise HTTPException(422, str(exc)) from exc
    log_activity(session, actor=actor, action="candidate.approve",
                 entity_type="candidate", entity_id=candidate_id,
                 detail={"tool_id": str(tool.id), "slug": tool.slug})
    session.commit()
    return _tool_dict(tool)


class RejectIn(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


@router.post("/candidates/{candidate_id}/reject")
def reject_candidate(
    candidate_id: str,
    body: RejectIn,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    cand = _get_or_404(session, Candidate, candidate_id)
    if cand.tool_id is not None:
        tool = session.get(Tool, cand.tool_id)
        if tool is not None and tool.status == "published":
            raise HTTPException(409, "This tool is live; remove it from the Tools page instead")
        if tool is not None:
            tool.status = "rejected"
    cand.status = "rejected"
    log_activity(session, actor=actor, action="candidate.reject",
                 entity_type="candidate", entity_id=candidate_id, detail={"reason": body.reason})
    session.commit()
    return _candidate_dict(cand)


@router.post("/candidates/{candidate_id}/recheck")
async def recheck_candidate(
    candidate_id: str,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    cand = _get_or_404(session, Candidate, candidate_id)
    result = await check_url(cand.website_url)
    cand.trust_score, cand.trust_status = result.score, result.status
    cand.trust_breakdown, cand.robots_allowed = result.breakdown, result.robots_allowed
    cand.trust_checked_at = datetime.now(timezone.utc)
    log_activity(session, actor=actor, action="candidate.recheck",
                 entity_type="candidate", entity_id=candidate_id,
                 detail={"score": result.score, "status": result.status})
    session.commit()
    return _candidate_dict(cand, detail=True)


@router.post("/trust/run", status_code=202)
async def run_trust(
    background: BackgroundTasks,
    limit: int = Query(default=25, ge=1, le=100),
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    log_activity(session, actor=actor, action="trust.run", detail={"limit": limit})
    session.commit()
    background.add_task(run_trust_checks, limit)
    return {"accepted": True, "limit": limit}


# ---- sources --------------------------------------------------------------------

@router.get("/sources")
def list_sources(session: Session = Depends(get_session)) -> dict:
    items = []
    for s in session.query(Source).order_by(Source.key).all():
        last = (
            session.query(SourceRun)
            .filter(SourceRun.source_id == s.id)
            .order_by(SourceRun.started_at.desc())
            .first()
        )
        items.append({
            "progress": directory_progress(session, s.id) if s.type == DIRECTORY_TYPE else None,
            "config": s.config if s.type == DIRECTORY_TYPE else None,
            "id": str(s.id), "key": s.key, "name": s.name, "type": s.type,
            "trust_level": s.trust_level, "schedule_cron": s.schedule_cron, "enabled": s.enabled,
            "candidates": session.query(func.count(Candidate.id)).filter(Candidate.source_id == s.id).scalar(),
            "last_run": None if last is None else {
                "status": last.status, "found": last.found_count, "new": last.new_count,
                "started_at": _iso(last.started_at), "error": last.error_message,
            },
        })
    return {"items": items}


class SourcePatch(BaseModel):
    enabled: bool


@router.patch("/sources/{source_id}")
def patch_source(
    source_id: str,
    body: SourcePatch,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    src = _get_or_404(session, Source, source_id)
    src.enabled = body.enabled
    log_activity(session, actor=actor, action="source.toggle",
                 entity_type="source", entity_id=source_id,
                 detail={"key": src.key, "enabled": body.enabled})
    session.commit()
    return {"id": source_id, "key": src.key, "enabled": src.enabled}


@router.post("/sources/{key}/run", status_code=202)
async def run_source(
    key: str,
    background: BackgroundTasks,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    from app.queue.jobs import poll_github, poll_hackernews  # local: avoids import cycle at startup

    jobs = {"hackernews": poll_hackernews, "github": poll_github}
    src = session.query(Source).filter(Source.key == key).one_or_none()
    if key in jobs:
        task, args = jobs[key], ({},)
    elif src is not None and src.type == DIRECTORY_TYPE:
        task, args = poll_directory, (key,)
    else:
        raise HTTPException(404, f"No runnable source: {key}")
    log_activity(session, actor=actor, action="source.run", entity_type="source", entity_id=key)
    session.commit()
    background.add_task(task, *args)
    return {"accepted": True, "source": key}


class DirectoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    sitemap_url: str = Field(max_length=500)
    include: list[str] = Field(min_length=1, max_length=5)
    terms_confirmed: bool


@router.post("/sources/directory", status_code=201)
def add_directory(
    body: DirectoryIn,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    """Register a directory website to read through its sitemap."""
    if not body.terms_confirmed:
        raise HTTPException(422, "Confirm you have checked this site's terms allow it")
    parsed = urlparse(body.sitemap_url.strip())
    if parsed.scheme != "https" or not parsed.hostname:
        raise HTTPException(422, "Sitemap URL must be a full https:// link")
    prefixes = []
    for raw in body.include:
        p = "/" + raw.strip().strip("/") + "/"
        if p == "//":
            continue
        prefixes.append(p)
    if not prefixes:
        raise HTTPException(422, "Give at least one tool-page path, e.g. /tool/")
    host = parsed.hostname.lower().removeprefix("www.")
    key = f"site:{host}"
    if session.query(Source.id).filter(Source.key == key).first():
        raise HTTPException(409, f"{host} is already a source")
    src = Source(
        key=key, name=body.name.strip(), type=DIRECTORY_TYPE, trust_level="medium",
        schedule_cron="15 * * * *", enabled=True,
        config={"site_name": body.name.strip(), "sitemaps": [body.sitemap_url.strip()],
                "include": prefixes, "per_run": 40, "terms_confirmed_by": actor},
    )
    session.add(src)
    log_activity(session, actor=actor, action="source.add", entity_type="source",
                 entity_id=key, detail={"sitemap": body.sitemap_url, "include": prefixes})
    session.commit()
    return {"id": str(src.id), "key": key}


# ---- tools ----------------------------------------------------------------------

@router.get("/tools")
def list_tools(
    status: str | None = None,
    category: str | None = None,
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: Session = Depends(get_session),
) -> dict:
    query = session.query(Tool)
    if status:
        query = query.filter(Tool.status == status)
    if category:
        query = query.filter(Tool.category == category)
    if q:
        query = query.filter(Tool.name.ilike(f"%{q}%"))
    total = query.count()
    rows = query.order_by(Tool.updated_at.desc()).offset(offset).limit(limit).all()
    return {"total": total, "items": [_tool_dict(t) for t in rows]}


@router.get("/tools/{tool_id}")
def get_tool(tool_id: str, session: Session = Depends(get_session)) -> dict:
    return _tool_dict(_get_or_404(session, Tool, tool_id))


class ToolPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=512)
    category: str | None = None
    description: str | None = Field(default=None, min_length=20, max_length=2000)
    price_type: str | None = None
    tags: list[str] | None = Field(default=None, max_length=10)
    status: str | None = None
    tagline: str | None = Field(default=None, max_length=200)


@router.patch("/tools/{tool_id}")
def patch_tool(
    tool_id: str,
    body: ToolPatch,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    tool = _get_or_404(session, Tool, tool_id)
    changes = body.model_dump(exclude_unset=True)
    if "category" in changes and changes["category"] not in CATEGORY_SLUGS:
        raise HTTPException(422, f"category must be one of {', '.join(CATEGORY_SLUGS)}")
    if "price_type" in changes and changes["price_type"] not in PRICE_TYPES:
        raise HTTPException(422, f"price_type must be one of {', '.join(PRICE_TYPES)}")
    if "status" in changes and changes["status"] not in TOOL_STATUSES:
        raise HTTPException(422, f"status must be one of {', '.join(TOOL_STATUSES)}")
    for field, value in changes.items():
        setattr(tool, field, value)
    if changes.get("status") == "published" and tool.published_at is None:
        tool.published_at = datetime.now(timezone.utc)
    if "status" in changes:  # keep the linked candidate in step
        for cand in session.query(Candidate).filter(Candidate.tool_id == tool.id):
            cand.status = changes["status"] if changes["status"] != "removed" else "rejected"
    log_activity(session, actor=actor, action="tool.update", entity_type="tool",
                 entity_id=tool_id, detail={"fields": sorted(changes)})
    session.commit()
    return _tool_dict(tool)


@router.delete("/tools/{tool_id}")
def remove_tool(
    tool_id: str,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    """Soft delete: status -> removed (kept so the URL stays deduped)."""
    tool = _get_or_404(session, Tool, tool_id)
    tool.status = "removed"
    log_activity(session, actor=actor, action="tool.remove", entity_type="tool", entity_id=tool_id)
    session.commit()
    return _tool_dict(tool)


# ---- pipeline, costs, settings, activity ----------------------------------------

@router.post("/pipeline/run", status_code=202)
async def run_pipeline_now(
    background: BackgroundTasks,
    limit: int = Query(default=10, ge=1, le=50),
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    from app.services.pipeline import run_pipeline

    log_activity(session, actor=actor, action="pipeline.run", detail={"limit": limit})
    session.commit()
    background.add_task(run_pipeline, limit, force=True)
    return {"accepted": True, "limit": limit}


@router.post("/candidates/{candidate_id}/generate")
async def generate_for_candidate(
    candidate_id: str,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    """Run the AI pipeline on one candidate now (writes a draft and applies the rules)."""
    from app.services.pipeline import process_candidate

    cand = _get_or_404(session, Candidate, candidate_id)
    if cand.tool_id is not None:
        raise HTTPException(409, "This candidate already has a listing; edit it on the Tools page")
    cand.status, cand.pipeline_status = "candidate", None
    log_activity(session, actor=actor, action="pipeline.generate", entity_type="candidate",
                 entity_id=candidate_id)
    session.commit()
    return await process_candidate(cand.id)


@router.get("/pipeline-runs")
def pipeline_runs(
    limit: int = Query(default=50, ge=1, le=200), session: Session = Depends(get_session)
) -> dict:
    rows = session.query(PipelineRun).order_by(PipelineRun.created_at.desc()).limit(limit).all()
    return {"items": [{
        "id": str(r.id), "candidate_id": str(r.candidate_id), "step": r.step, "status": r.status,
        "error": r.error_message, "output": r.output_summary,
        "started_at": _iso(r.started_at), "finished_at": _iso(r.finished_at),
    } for r in rows]}


@router.get("/costs")
def costs(days: int = Query(default=30, ge=1, le=90), session: Session = Depends(get_session)) -> dict:
    since = datetime.now(timezone.utc) - timedelta(days=days)
    day = cast(AiCall.created_at, Date)
    daily = (
        session.query(day, AiCall.provider, func.count(), func.coalesce(func.sum(AiCall.cost_usd), 0),
                      func.coalesce(func.sum(AiCall.input_tokens), 0),
                      func.coalesce(func.sum(AiCall.output_tokens), 0))
        .filter(AiCall.created_at >= since)
        .group_by(day, AiCall.provider)
        .order_by(day.desc())
        .all()
    )
    items = [{"date": d.isoformat(), "provider": p, "calls": n, "cost_usd": float(c),
              "input_tokens": int(i), "output_tokens": int(o)} for d, p, n, c, i, o in daily]

    from app.core.config import get_settings
    from app.services.llm import ai_budget, spent_today_and_month

    month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    by_task = (
        session.query(AiCall.task, func.count(), func.coalesce(func.sum(AiCall.cost_usd), 0))
        .filter(AiCall.created_at >= month_start)
        .group_by(AiCall.task)
        .order_by(func.sum(AiCall.cost_usd).desc())
        .all()
    )
    settings = settings_store.get_all(session)
    today, month = spent_today_and_month(session)
    s = get_settings()
    return {
        "days": days, "total_usd": round(sum(i["cost_usd"] for i in items), 6), "items": items,
        "budget": {
            "today_usd": today, "month_usd": month,
            "daily_cap_usd": float(settings["daily_ai_cap_usd"]),
            "monthly_cap_usd": float(settings["monthly_ai_cap_usd"]),
            "blog_reserve_usd": float(settings["blog_ai_reserve_usd"]),
            "listings_status": ai_budget(session, settings).status,
            "blog_status": ai_budget(session, settings, blog=True).status,
            "prices": {"input_per_m": s.ai_price_input_per_m, "output_per_m": s.ai_price_output_per_m,
                       "embed_per_m": s.ai_price_embed_per_m, "model": s.ai_model_primary},
        },
        "month_by_task": [{"task": t, "calls": n, "cost_usd": float(c)} for t, n, c in by_task],
    }


@router.get("/settings")
def get_settings_(session: Session = Depends(get_session)) -> dict:
    return settings_store.get_all(session)


@router.put("/settings")
def put_settings(
    body: dict,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    from app.services.pipeline import release_waiting

    try:
        values = settings_store.set_values(session, body)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    log_activity(session, actor=actor, action="settings.update", detail=body)
    # A new publish bar applies to the review queue at once (tools held back only by trust).
    released = release_waiting(session, values)
    session.commit()
    return values | {"released_from_queue": len(released)}


@router.get("/activity")
def activity(
    limit: int = Query(default=50, ge=1, le=200), session: Session = Depends(get_session)
) -> dict:
    rows = session.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(limit).all()
    return {"items": [{
        "id": str(r.id), "actor": r.actor, "action": r.action, "entity_type": r.entity_type,
        "entity_id": r.entity_id, "detail": r.detail, "created_at": _iso(r.created_at),
    } for r in rows]}


# ---- maintenance ----------------------------------------------------------------

@router.post("/maintenance/normalize-candidates")
def normalize_candidates(
    dry_run: bool = True,
    actor: str = Depends(require_admin),
    session: Session = Depends(get_session),
) -> dict:
    """Re-normalize candidate URL keys; drop untouched (status=candidate) duplicates.

    Fixes legacy rows saved before the normalizer treated trailing slashes. Dry run by default.
    """
    rows = session.query(Candidate).order_by(Candidate.found_at.asc()).all()
    seen: dict[str, Candidate] = {}
    updates, deletes = [], []
    for c in rows:
        key = normalize_website_url(c.website_url_normalized) or c.website_url_normalized
        keeper = seen.get(key)
        if keeper is None:
            seen[key] = c
            if key != c.website_url_normalized:
                updates.append((c, key))
        elif c.status == "candidate" and c.tool_id is None:
            deletes.append(c)
        # else: touched duplicate — leave for manual review
    if not dry_run:
        for c in deletes:
            session.query(PipelineRun).filter(PipelineRun.candidate_id == c.id).delete()
            session.delete(c)
        session.flush()
        taken = {c.website_url_normalized for c in rows if c not in deletes}
        for c, key in updates:
            if key not in taken:  # never collide with a row we kept untouched
                c.website_url_normalized = key
                taken.add(key)
        log_activity(session, actor=actor, action="maintenance.normalize",
                     detail={"updated": len(updates), "deleted": len(deletes)})
        session.commit()
    return {"dry_run": dry_run, "would_update": len(updates), "would_delete": len(deletes)}
