"""Raw discovery finds before / during pipeline."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from pgvector.sqlalchemy import Vector
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.models.constants import EMBEDDING_DIMENSIONS

if TYPE_CHECKING:
    from app.db.models.pipeline_run import PipelineRun
    from app.db.models.source import Source
    from app.db.models.tool import Tool


class Candidate(Base):
    __tablename__ = "candidates"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    source_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sources.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(512), nullable=False)
    website_url: Mapped[str] = mapped_column(Text, nullable=False)
    website_url_normalized: Mapped[str] = mapped_column(
        String(2048), unique=True, nullable=False, index=True
    )
    # Same-tool identity (app.services.same_tool.dedupe_key); not unique here, see tools.
    dedupe_key: Mapped[str | None] = mapped_column(String(2048), nullable=True, index=True)
    raw_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    found_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # When the source listed it (directory sitemap date / post date); newest is processed first.
    listed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="candidate", index=True
    )
    tool_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tools.id"), nullable=True
    )
    # Large (search data for duplicate checks / similar tools): loaded only when read, so
    # lists don't pull it over the network for every row.
    embedding: Mapped[list[float] | None] = mapped_column(
        Vector(EMBEDDING_DIMENSIONS), nullable=True, deferred=True
    )
    # Trust checks (Week 2): null trust_status = not checked yet
    trust_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    trust_breakdown: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    trust_status: Mapped[str | None] = mapped_column(
        String(32), nullable=True, index=True
    )
    robots_allowed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    trust_checked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # AI pipeline (Task C): null = not processed | done | skipped | error
    pipeline_status: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    pipeline_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decision: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    source: Mapped[Source] = relationship(back_populates="candidates")
    tool: Mapped[Tool | None] = relationship(back_populates="candidates")
    pipeline_runs: Mapped[list[PipelineRun]] = relationship(back_populates="candidate")
