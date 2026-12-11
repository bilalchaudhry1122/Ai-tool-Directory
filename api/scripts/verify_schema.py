"""Verify migrated tables exist. Does not print secrets."""

from __future__ import annotations

from sqlalchemy import text

from app.db.session import get_engine


def main() -> None:
    engine = get_engine()
    with engine.connect() as conn:
        tables = conn.execute(
            text(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
                ORDER BY table_name
                """
            )
        ).fetchall()
        print("tables=", [row[0] for row in tables])

        ext = conn.execute(
            text("SELECT extname FROM pg_extension WHERE extname = 'vector'")
        ).fetchone()
        print("vector_ext=", bool(ext))

        hn = conn.execute(
            text("SELECT key, name, enabled FROM sources WHERE key = 'hackernews'")
        ).fetchone()
        print("hn_seed=", dict(hn._mapping) if hn else None)

        ver = conn.execute(text("SELECT version_num FROM alembic_version")).fetchone()
        print("alembic=", ver[0] if ver else None)


if __name__ == "__main__":
    main()
