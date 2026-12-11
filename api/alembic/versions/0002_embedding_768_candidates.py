"""Add candidate embeddings; resize tools.embedding to 768.

Revision ID: 0002_embedding_768
Revises: 0001_initial_schema
Create Date: 2026-12-02

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector

revision: str = "0002_embedding_768"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

EMBEDDING_DIMENSIONS = 768


def upgrade() -> None:
    # Drop unused 1536-dim column data (none populated yet in MVP) and recreate at 768.
    op.execute("ALTER TABLE tools DROP COLUMN IF EXISTS embedding")
    op.add_column(
        "tools",
        sa.Column("embedding", Vector(EMBEDDING_DIMENSIONS), nullable=True),
    )
    op.add_column(
        "candidates",
        sa.Column("embedding", Vector(EMBEDDING_DIMENSIONS), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("candidates", "embedding")
    op.execute("ALTER TABLE tools DROP COLUMN IF EXISTS embedding")
    op.add_column(
        "tools",
        sa.Column("embedding", Vector(1536), nullable=True),
    )
