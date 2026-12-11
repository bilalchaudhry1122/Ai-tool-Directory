"""Blog kinds: "news" (news roundups, /news) and "guide" (guides from our own listings, /blog).

Existing keywords and posts are news. A keyword is unique per kind, so "AI music" can be both
a news topic and a guide topic.

Revision ID: 0011_blog_kind
Revises: 0010_blog
Create Date: 2026-12-09

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0011_blog_kind"
down_revision: Union[str, Sequence[str], None] = "0010_blog"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    for table in ("blog_keywords", "blog_posts"):
        op.add_column(table, sa.Column("kind", sa.String(16), nullable=False, server_default="news"))
    op.create_index("ix_blog_posts_kind", "blog_posts", ["kind"])
    op.drop_constraint("blog_keywords_keyword_key", "blog_keywords", type_="unique")
    op.create_unique_constraint("uq_blog_keywords_kind_keyword", "blog_keywords", ["kind", "keyword"])


def downgrade() -> None:
    op.drop_constraint("uq_blog_keywords_kind_keyword", "blog_keywords", type_="unique")
    op.execute("DELETE FROM blog_keywords WHERE kind <> 'news'")
    op.create_unique_constraint("blog_keywords_keyword_key", "blog_keywords", ["keyword"])
    op.drop_index("ix_blog_posts_kind", table_name="blog_posts")
    for table in ("blog_posts", "blog_keywords"):
        op.drop_column(table, "kind")
