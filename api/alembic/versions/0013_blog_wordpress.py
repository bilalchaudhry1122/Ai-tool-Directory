"""Blog editor, everything WordPress + Yoast give a post: media, revisions, social, advanced SEO.

blog_posts gets:
- og_title / og_description / og_image_id: what Facebook, X, LinkedIn and chat apps show
  (empty = SEO title / meta description / featured image).
- featured_image_id: the post's picture on the blog and at the top of the post (none = auto cover).
- noindex / nofollow / canonical_url / breadcrumb_title / schema_type / cornerstone: Yoast "Advanced".
- related_keywords: extra search phrases checked like the focus keyword.
- tags, author_name, pinned ("sticky": lead story of the blog front page).
- status "scheduled": goes live by itself at published_at.

New tables: blog_media (uploaded pictures, stored in the database) and blog_post_revisions
(a copy of the post at every save, so an earlier version can be brought back).

Revision ID: 0013_blog_wordpress
Revises: 0012_blog_editor
Create Date: 2026-12-10

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision: str = "0013_blog_wordpress"
down_revision: Union[str, Sequence[str], None] = "0012_blog_editor"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "blog_media",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("filename", sa.String(200), nullable=False),
        sa.Column("alt", sa.String(300), nullable=False, server_default=""),
        sa.Column("mime", sa.String(40), nullable=False),
        sa.Column("width", sa.Integer, nullable=False),
        sa.Column("height", sa.Integer, nullable=False),
        sa.Column("size", sa.Integer, nullable=False),
        sa.Column("data", sa.LargeBinary, nullable=False),
        sa.Column("created_by", sa.String(80), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table(
        "blog_post_revisions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("post_id", UUID(as_uuid=True), sa.ForeignKey("blog_posts.id", ondelete="CASCADE"),
                  nullable=False),
        sa.Column("actor", sa.String(80), nullable=False),
        sa.Column("note", sa.String(80), nullable=False),
        sa.Column("changed", JSONB, nullable=False, server_default="[]"),
        sa.Column("data", JSONB, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_blog_post_revisions_post", "blog_post_revisions", ["post_id", "created_at"])

    media_fk = dict(nullable=True)
    op.add_column("blog_posts", sa.Column(
        "featured_image_id", UUID(as_uuid=True), sa.ForeignKey("blog_media.id", ondelete="SET NULL"), **media_fk))
    op.add_column("blog_posts", sa.Column(
        "og_image_id", UUID(as_uuid=True), sa.ForeignKey("blog_media.id", ondelete="SET NULL"), **media_fk))
    op.add_column("blog_posts", sa.Column("og_title", sa.String(120), nullable=True))
    op.add_column("blog_posts", sa.Column("og_description", sa.String(320), nullable=True))
    op.add_column("blog_posts", sa.Column("noindex", sa.Boolean, nullable=False, server_default=sa.false()))
    op.add_column("blog_posts", sa.Column("nofollow", sa.Boolean, nullable=False, server_default=sa.false()))
    op.add_column("blog_posts", sa.Column("canonical_url", sa.String(500), nullable=True))
    op.add_column("blog_posts", sa.Column("breadcrumb_title", sa.String(120), nullable=True))
    op.add_column("blog_posts", sa.Column("schema_type", sa.String(32), nullable=True))
    op.add_column("blog_posts", sa.Column("cornerstone", sa.Boolean, nullable=False, server_default=sa.false()))
    op.add_column("blog_posts", sa.Column("related_keywords", JSONB, nullable=False, server_default="[]"))
    op.add_column("blog_posts", sa.Column("tags", JSONB, nullable=False, server_default="[]"))
    op.add_column("blog_posts", sa.Column("author_name", sa.String(80), nullable=True))
    op.add_column("blog_posts", sa.Column("pinned", sa.Boolean, nullable=False, server_default=sa.false()))
    op.create_index("ix_blog_posts_tags", "blog_posts", ["tags"], postgresql_using="gin")


def downgrade() -> None:
    op.drop_index("ix_blog_posts_tags", table_name="blog_posts")
    for col in ("pinned", "author_name", "tags", "related_keywords", "cornerstone", "schema_type",
                "breadcrumb_title", "canonical_url", "nofollow", "noindex", "og_description", "og_title",
                "og_image_id", "featured_image_id"):
        op.drop_column("blog_posts", col)
    op.drop_index("ix_blog_post_revisions_post", table_name="blog_post_revisions")
    op.drop_table("blog_post_revisions")
    op.drop_table("blog_media")
