"""Directory sources: source_items table + Futurepedia and AI Kendra seeds.

Revision ID: 0006_directory_sources
Revises: 0005_admin_tables
Create Date: 2026-12-07

"""

from __future__ import annotations

import json
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006_directory_sources"
down_revision: Union[str, Sequence[str], None] = "0005_admin_tables"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SEEDS = [
    (
        "a0000000-0000-4000-8000-000000000003",
        "site:futurepedia.io",
        "Futurepedia",
        {
            "site_name": "Futurepedia",
            "sitemaps": ["https://www.futurepedia.io/sitemap_tools.xml"],
            "include": ["/tool/"],
            "per_run": 40,
        },
    ),
    (
        "a0000000-0000-4000-8000-000000000004",
        "site:aikendra.com",
        "AI Kendra",
        {
            "site_name": "AI Kendra",
            "sitemaps": ["https://aikendra.com/sitemap.xml"],
            "include": ["/ai-tools/tool/", "/open-source/"],
            "per_run": 40,
        },
    ),
]


def upgrade() -> None:
    op.create_table(
        "source_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "source_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("sources.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("item_url", sa.String(2048), nullable=False),
        sa.Column("status", sa.String(32), nullable=False),
        sa.Column("tool_url", sa.Text(), nullable=True),
        sa.Column("tool_name", sa.String(512), nullable=True),
        sa.Column(
            "processed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.UniqueConstraint("source_id", "item_url", name="uq_source_items_url"),
    )
    op.create_index("ix_source_items_source_id", "source_items", ["source_id"])

    for sid, key, name, config in SEEDS:
        op.execute(
            sa.text(
                """
                INSERT INTO sources (id, key, name, type, config, trust_level, schedule_cron, enabled)
                VALUES (CAST(:id AS uuid), :key, :name, 'directory', CAST(:config AS jsonb),
                        'medium', '15 * * * *', true)
                ON CONFLICT (key) DO NOTHING
                """
            ).bindparams(id=sid, key=key, name=name, config=json.dumps(config))
        )


def downgrade() -> None:
    # Candidates may reference these sources, so disable rather than delete them.
    op.execute(sa.text("UPDATE sources SET enabled = false WHERE type = 'directory'"))
    op.drop_index("ix_source_items_source_id", table_name="source_items")
    op.drop_table("source_items")
