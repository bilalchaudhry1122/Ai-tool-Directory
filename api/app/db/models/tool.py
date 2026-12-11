"""Published / pipeline tool listings."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import DateTime, Float, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.models.constants import EMBEDDING_DIMENSIONS

if TYPE_CHECKING:
    from app.db.models.candidate import Candidate
    from app.db.models.source import Source


class Tool(Base):
    __tablename__ = "tools"
    # A tool can be listed only once: one row per same-tool identity, removed rows included.
    __table_args__ = (
        Index("uq_tools_dedupe_key", "dedupe_key", unique=True,
              postgresql_where=text("dedupe_key IS NOT NULL")),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(512), nullable=False)
    slug: Mapped[str | None] = mapped_column(
        String(160), unique=True, nullable=True, index=True
    )
    website_url: Mapped[str] = mapped_column(Text, nullable=False)
    website_url_normalized: Mapped[str] = mapped_column(
        String(2048), unique=True, nullable=False, index=True
    )
    dedupe_key: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    logo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    price_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    category: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    tags: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    tagline: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # key_features, use_cases, audience, faq, pricing_summary, source_name
    details: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="candidate", index=True
    )
    trust_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    trust_breakdown: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    # Large (search data for duplicate checks / similar tools): loaded only when read, so
    # lists don't pull it over the network for every row.
    embedding: Mapped[list[float] | None] = mapped_column(
        Vector(EMBEDDING_DIMENSIONS), nullable=True, deferred=True
    )
    source_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sources.id"), nullable=True
    )
    published_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # When the source listed the tool (directory sitemap date / post date). Public "newest"
    # order uses this, so the newest tools stay on top however late we publish them.
    listed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    source: Mapped[Source | None] = relationship(back_populates="tools")
    candidates: Mapped[list[Candidate]] = relationship(back_populates="tool")
