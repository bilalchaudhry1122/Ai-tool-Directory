"""Trust-check columns on candidates + page_cache table.

Revision ID: 0004_trust_checks
Revises: 0003_seed_github
Create Date: 2026-12-07

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004_trust_checks"
down_revision: Union[str, Sequence[str], None] = "0003_seed_github"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("candidates", sa.Column("trust_score", sa.Float(), nullable=True))
    op.add_column(
        "candidates",
        sa.Column("trust_breakdown", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column("candidates", sa.Column("trust_status", sa.String(32), nullable=True))
    op.add_column("candidates", sa.Column("robots_allowed", sa.Boolean(), nullable=True))
    op.add_column(
        "candidates",
        sa.Column("trust_checked_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_candidates_trust_status", "candidates", ["trust_status"])

    op.create_table(
        "page_cache",
        sa.Column("url_normalized", sa.String(2048), primary_key=True),
        sa.Column("final_url", sa.Text(), nullable=True),
        sa.Column("status_code", sa.Integer(), nullable=True),
        sa.Column("content_hash", sa.String(64), nullable=True),
        sa.Column("text", sa.Text(), nullable=True),
        sa.Column("robots_allowed", sa.Boolean(), nullable=True),
        sa.Column("meta", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("error", sa.String(128), nullable=True),
        sa.Column(
            "fetched_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_table("page_cache")
    op.drop_index("ix_candidates_trust_status", table_name="candidates")
    for col in (
        "trust_checked_at",
        "robots_allowed",
        "trust_status",
        "trust_breakdown",
        "trust_score",
    ):
        op.drop_column("candidates", col)
