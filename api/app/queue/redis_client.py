"""Redis client wired to REDIS_URL (Upstash / Railway)."""

from functools import lru_cache

from redis import Redis

from app.core.config import get_settings


@lru_cache
def get_redis() -> Redis:
    settings = get_settings()
    if not settings.redis_url:
        raise RuntimeError("REDIS_URL is not set")

    return Redis.from_url(
        settings.redis_url,
        decode_responses=True,
        socket_connect_timeout=5,
        socket_timeout=5,
    )


def check_redis() -> tuple[bool, str]:
    """Return (ok, detail). Never include the connection string."""
    settings = get_settings()
    if not settings.redis_url:
        return False, "REDIS_URL is not set"

    try:
        client = get_redis()
        if client.ping():
            return True, "ok"
        return False, "ping_failed"
    except Exception as exc:  # noqa: BLE001 — health must never raise
        return False, type(exc).__name__
