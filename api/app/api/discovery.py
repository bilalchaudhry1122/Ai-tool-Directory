"""Read-only discovery endpoints from Week 1. Admin login required: they list unchecked and
rejected sites (some unsafe) and internal error messages, which must not be public."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.admin_auth import require_admin
from app.db.models.candidate import Candidate
from app.db.models.source import Source
from app.db.models.source_run import SourceRun
from app.db.session import get_engine

router = APIRouter(tags=["discovery"], dependencies=[Depends(require_admin)])


@router.get("/sources")
def list_sources() -> dict:
    engine = get_engine()
    with Session(engine) as session:
        rows = session.query(Source).order_by(Source.key).all()
        return {
            "items": [
                {
                    "id": str(s.id),
                    "key": s.key,
                    "name": s.name,
                    "type": s.type,
                    "trust_level": s.trust_level,
                    "schedule_cron": s.schedule_cron,
                    "enabled": s.enabled,
                }
                for s in rows
            ]
        }


@router.get("/candidates")
def list_candidates(limit: int = Query(default=50, ge=1, le=200)) -> dict:
    engine = get_engine()
    with Session(engine) as session:
        total = session.query(Candidate).count()
        rows = (
            session.query(Candidate)
            .order_by(Candidate.found_at.desc())
            .limit(limit)
            .all()
        )
        return {
            "total": total,
            "count": len(rows),
            "items": [
                {
                    "id": str(c.id),
                    "name": c.name,
                    "website_url": c.website_url,
                    "website_url_normalized": c.website_url_normalized,
                    "status": c.status,
                    "trust_score": c.trust_score,
                    "trust_status": c.trust_status,
                    "robots_allowed": c.robots_allowed,
                    "found_at": c.found_at.isoformat() if c.found_at else None,
                    "source_id": str(c.source_id),
                }
                for c in rows
            ],
        }


@router.get("/source-runs")
def list_source_runs(limit: int = Query(default=20, ge=1, le=100)) -> dict:
    engine = get_engine()
    with Session(engine) as session:
        rows = (
            session.query(SourceRun)
            .order_by(SourceRun.started_at.desc())
            .limit(limit)
            .all()
        )
        return {
            "items": [
                {
                    "id": str(r.id),
                    "source_id": str(r.source_id),
                    "status": r.status,
                    "found_count": r.found_count,
                    "new_count": r.new_count,
                    "error_message": r.error_message,
                    "started_at": r.started_at.isoformat() if r.started_at else None,
                    "finished_at": r.finished_at.isoformat() if r.finished_at else None,
                }
                for r in rows
            ]
        }
