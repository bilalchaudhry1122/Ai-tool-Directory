"""Append-only activity log helper."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.db.models.activity_log import ActivityLog


def log_activity(
    session: Session,
    *,
    actor: str,
    action: str,
    entity_type: str | None = None,
    entity_id: str | None = None,
    detail: dict | None = None,
) -> None:
    session.add(
        ActivityLog(
            actor=actor,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            detail=detail,
        )
    )
