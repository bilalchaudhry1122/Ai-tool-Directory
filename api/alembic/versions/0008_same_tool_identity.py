"""Same-tool identity (dedupe_key) on tools + candidates, and candidates.listed_at.

A tool can be listed only once: tools.dedupe_key is unique (removed tools keep theirs).
candidates.listed_at is when the source listed the tool, so the newest is processed first.

Revision ID: 0008_same_tool_identity
Revises: 0007_listing_details
Create Date: 2026-12-08

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008_same_tool_identity"
down_revision: Union[str, Sequence[str], None] = "0007_listing_details"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_SET_KEYS = sa.text(
    "UPDATE {table} t SET dedupe_key = v.k "
    "FROM unnest(CAST(:ids AS uuid[]), CAST(:keys AS text[])) AS v(id, k) WHERE t.id = v.id"
)


def _backfill(bind, table: str, order: str) -> None:
    from app.services.same_tool import dedupe_key

    rows = bind.execute(sa.text(f"SELECT id, website_url FROM {table} ORDER BY {order}")).fetchall()
    ids, keys, taken = [], [], set()
    for row_id, url in rows:
        key = dedupe_key(url)
        if key is None:
            continue
        if table == "tools":
            if key in taken:  # keep the oldest listing's claim; later ones stay without a key
                print(f"  tools: {url} shares identity {key} with an older listing; left without key")
                continue
            taken.add(key)
        ids.append(str(row_id))
        keys.append(key)
    if ids:
        bind.execute(sa.text(_SET_KEYS.text.format(table=table)), {"ids": ids, "keys": keys})


def upgrade() -> None:
    op.add_column("tools", sa.Column("dedupe_key", sa.String(2048), nullable=True))
    op.add_column("candidates", sa.Column("dedupe_key", sa.String(2048), nullable=True))
    op.add_column("candidates", sa.Column("listed_at", sa.DateTime(timezone=True), nullable=True))

    bind = op.get_bind()
    _backfill(bind, "tools", "created_at ASC")
    _backfill(bind, "candidates", "found_at ASC")
    # API sources record the post/repo date as found_at; directory dates come from the sitemap
    # on the next directory run.
    bind.execute(sa.text(
        "UPDATE candidates c SET listed_at = c.found_at FROM sources s "
        "WHERE s.id = c.source_id AND s.type <> 'directory'"
    ))

    op.create_index("ix_candidates_dedupe_key", "candidates", ["dedupe_key"])
    op.create_index("ix_candidates_listed_at", "candidates", ["listed_at"])
    op.create_index(
        "uq_tools_dedupe_key", "tools", ["dedupe_key"], unique=True,
        postgresql_where=sa.text("dedupe_key IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_tools_dedupe_key", table_name="tools")
    op.drop_index("ix_candidates_listed_at", table_name="candidates")
    op.drop_index("ix_candidates_dedupe_key", table_name="candidates")
    op.drop_column("candidates", "listed_at")
    op.drop_column("candidates", "dedupe_key")
    op.drop_column("tools", "dedupe_key")
