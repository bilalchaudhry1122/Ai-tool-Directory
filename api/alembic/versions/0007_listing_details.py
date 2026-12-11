"""Rich listings: tools.tagline/details, candidates pipeline status.

Revision ID: 0007_listing_details
Revises: 0006_directory_sources
Create Date: 2026-12-07

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0007_listing_details"
down_revision: Union[str, Sequence[str], None] = "0006_directory_sources"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("tools", sa.Column("tagline", sa.String(200), nullable=True))
    op.add_column(
        "tools", sa.Column("details", postgresql.JSONB(astext_type=sa.Text()), nullable=True)
    )
    op.add_column("candidates", sa.Column("pipeline_status", sa.String(32), nullable=True))
    op.add_column(
        "candidates", sa.Column("pipeline_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "candidates",
        sa.Column("decision", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.create_index("ix_candidates_pipeline_status", "candidates", ["pipeline_status"])
    op.create_index("ix_tools_published_at", "tools", ["published_at"])


def downgrade() -> None:
    op.drop_index("ix_tools_published_at", table_name="tools")
    op.drop_index("ix_candidates_pipeline_status", table_name="candidates")
    for col in ("decision", "pipeline_at", "pipeline_status"):
        op.drop_column("candidates", col)
    op.drop_column("tools", "details")
    op.drop_column("tools", "tagline")
