"""SQLAlchemy engine/session wired to DATABASE_URL."""

import asyncio
from collections.abc import Callable, Generator
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache, partial
from typing import TypeVar

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.db.url import sqlalchemy_database_url


@lru_cache
def get_engine() -> Engine:
    settings = get_settings()
    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is not set")

    return create_engine(
        sqlalchemy_database_url(settings.database_url),
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=5,
    )


T = TypeVar("T")

# Database work from async jobs runs here, not on the event loop. Each round trip to the
# database takes a large fraction of a second; done on the loop it freezes every other job
# (website checks, page reads) for that time. Size stays below the engine's 10 connections.
_DB_POOL = ThreadPoolExecutor(max_workers=8, thread_name_prefix="db")


async def run_db(fn: Callable[..., T], /, *args, **kwargs) -> T:
    """Run blocking database work (a function that opens its own Session) off the event loop."""
    return await asyncio.get_running_loop().run_in_executor(_DB_POOL, partial(fn, *args, **kwargs))


def get_session() -> Generator[Session, None, None]:
    SessionLocal = sessionmaker(bind=get_engine(), autoflush=False, autocommit=False)
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_database() -> tuple[bool, str]:
    """Return (ok, detail). Never include the connection string."""
    settings = get_settings()
    if not settings.database_url:
        return False, "DATABASE_URL is not set"

    try:
        engine = get_engine()
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, "ok"
    except Exception as exc:  # noqa: BLE001 — health must never raise
        return False, type(exc).__name__
