"""Blog editor (WordPress-style): SEO fields, old addresses, last human edit.

- seo_title / meta_description: what Google shows; empty = the post title / summary.
- focus_keyword: the search phrase the post should rank for (SEO checklist).
- old_slugs: earlier addresses of a post; links to them redirect to the current one.
- edited_at: when the admin last saved the post in the editor.

Revision ID: 0012_blog_editor
Revises: 0011_blog_kind
Create Date: 2026-12-10

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0012_blog_editor"
down_revision: Union[str, Sequence[str], None] = "0011_blog_kind"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("blog_posts", sa.Column("seo_title", sa.String(120), nullable=True))
    op.add_column("blog_posts", sa.Column("meta_description", sa.String(320), nullable=True))
    op.add_column("blog_posts", sa.Column("focus_keyword", sa.String(80), nullable=True))
    op.add_column("blog_posts", sa.Column("old_slugs", JSONB, nullable=False, server_default="[]"))
    op.add_column("blog_posts", sa.Column("edited_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_blog_posts_old_slugs", "blog_posts", ["old_slugs"], postgresql_using="gin")


def downgrade() -> None:
    op.drop_index("ix_blog_posts_old_slugs", table_name="blog_posts")
    for col in ("edited_at", "old_slugs", "focus_keyword", "meta_description", "seo_title"):
        op.drop_column("blog_posts", col)
