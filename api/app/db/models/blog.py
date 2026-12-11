"""Blog: keywords the admin chooses, and the news roundups written for them."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (Boolean, DateTime, ForeignKey, Integer, LargeBinary, String, Text,
                        UniqueConstraint, func)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, deferred, mapped_column, relationship

from app.db.base import Base

# scheduled: goes live by itself at published_at (WordPress "Scheduled").
POST_STATUSES = ("draft", "scheduled", "published", "rejected")
SCHEMA_TYPES = ("Article", "BlogPosting", "NewsArticle")
# news: roundups of the week's news. guide: guides written from our own listings. Both on /blog.
KINDS = ("news", "guide")


class BlogKeyword(Base):
    __tablename__ = "blog_keywords"
    __table_args__ = (UniqueConstraint("kind", "keyword", name="uq_blog_keywords_kind_keyword"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="news", server_default="news")
    keyword: Mapped[str] = mapped_column(String(80), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # When the robot last tried this keyword (the one waiting longest goes next).
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class BlogPost(Base):
    __tablename__ = "blog_posts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="news", server_default="news",
                                      index=True)
    # Null for attempts that never produced a draft (e.g. too few sources).
    slug: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True)
    keyword_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("blog_keywords.id", ondelete="SET NULL"), nullable=True,
        index=True,
    )
    keyword: Mapped[str] = mapped_column(String(80), nullable=False)  # kept if the keyword is deleted
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    # {"intro": str, "points": [{"heading", "body", "sources": [int]}], "faq": [{"question", "answer"}]}
    content: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    # [{"n": 1, "title", "url", "site", "published_at"}] - every link in the post comes from here
    sources: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    tool_slugs: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="draft", index=True)
    # SEO (editor): empty seo_title / meta_description fall back to title / summary.
    seo_title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    meta_description: Mapped[str | None] = mapped_column(String(320), nullable=True)
    focus_keyword: Mapped[str | None] = mapped_column(String(80), nullable=True)
    # Earlier addresses of a live post; links to them redirect to the current slug.
    old_slugs: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Everything else WordPress + Yoast give a post (all optional; empty = sensible default).
    featured_image_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("blog_media.id", ondelete="SET NULL"), nullable=True)
    og_title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    og_description: Mapped[str | None] = mapped_column(String(320), nullable=True)
    og_image_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("blog_media.id", ondelete="SET NULL"), nullable=True)
    noindex: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    nofollow: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    canonical_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    breadcrumb_title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    schema_type: Mapped[str | None] = mapped_column(String(32), nullable=True)  # None = by kind
    cornerstone: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    related_keywords: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    tags: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    author_name: Mapped[str | None] = mapped_column(String(80), nullable=True)  # None = the team
    # Sticky: shown as the lead story of the blog front page.
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    # The picture's details (never its bytes) come with the post in the same query.
    featured_image: Mapped["BlogMedia | None"] = relationship(foreign_keys=[featured_image_id], lazy="joined")
    og_image: Mapped["BlogMedia | None"] = relationship(foreign_keys=[og_image_id], lazy="select")
    # {"outcome", "reasons", "copy_ratio", "confidence", "model", "decided_at"}
    decision: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True,
                                                          index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class BlogMedia(Base):
    """A picture uploaded in the blog editor (checked, resized and stored as JPEG or PNG)."""

    __tablename__ = "blog_media"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    filename: Mapped[str] = mapped_column(String(200), nullable=False)
    alt: Mapped[str] = mapped_column(String(300), nullable=False, default="", server_default="")
    mime: Mapped[str] = mapped_column(String(40), nullable=False)
    width: Mapped[int] = mapped_column(Integer, nullable=False)
    height: Mapped[int] = mapped_column(Integer, nullable=False)
    size: Mapped[int] = mapped_column(Integer, nullable=False)
    data: Mapped[bytes] = deferred(mapped_column(LargeBinary, nullable=False))
    created_by: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class BlogPostRevision(Base):
    """A copy of a post's editable fields, saved every time the post is saved."""

    __tablename__ = "blog_post_revisions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    post_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("blog_posts.id", ondelete="CASCADE"), nullable=False)
    actor: Mapped[str] = mapped_column(String(80), nullable=False)
    note: Mapped[str] = mapped_column(String(80), nullable=False)  # "Published", "Saved draft", ...
    changed: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    data: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
