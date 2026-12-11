"""tools.listed_at: when the source listed the tool (public "newest first" order).

Revision ID: 0009_tool_listed_at
Revises: 0008_same_tool_identity
Create Date: 2026-12-08

"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0009_tool_listed_at"
down_revision: Union[str, Sequence[str], None] = "0008_same_tool_identity"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("tools", sa.Column("listed_at", sa.DateTime(timezone=True), nullable=True))
    bind = op.get_bind()
    bind.execute(sa.text(
        "UPDATE tools t SET listed_at = sub.d FROM ("
        "  SELECT tool_id, max(coalesce(listed_at, found_at)) AS d FROM candidates"
        "  WHERE tool_id IS NOT NULL GROUP BY tool_id"
        ") sub WHERE t.id = sub.tool_id"
    ))
    bind.execute(sa.text(
        "UPDATE tools SET listed_at = coalesce(published_at, created_at) WHERE listed_at IS NULL"
    ))
    op.create_index("ix_tools_listed_at", "tools", ["listed_at"])


def downgrade() -> None:
    op.drop_index("ix_tools_listed_at", table_name="tools")
    op.drop_column("tools", "listed_at")
