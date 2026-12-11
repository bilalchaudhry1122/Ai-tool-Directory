"""Seed GitHub discovery source.

Revision ID: 0003_seed_github
Revises: 0002_embedding_768
Create Date: 2026-12-02

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003_seed_github"
down_revision: Union[str, Sequence[str], None] = "0002_embedding_768"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            INSERT INTO sources (id, key, name, type, trust_level, schedule_cron, enabled)
            VALUES (
              'a0000000-0000-4000-8000-000000000002'::uuid,
              'github',
              'GitHub',
              'api',
              'medium',
              '25 */4 * * *',
              true
            )
            ON CONFLICT (key) DO NOTHING
            """
        )
    )


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM sources WHERE key = 'github'"))
