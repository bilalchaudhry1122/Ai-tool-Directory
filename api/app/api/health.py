"""Health check endpoints."""

from fastapi import APIRouter

from app.core.config import get_settings
from app.core.gemini_client import check_gemini, gemini_configured
from app.core.langsmith_client import check_langsmith, langsmith_configured
from app.core.openrouter_client import check_openrouter, openrouter_configured
from app.core.sentry import sentry_enabled
from app.db.session import check_database
from app.queue.jobs import HEARTBEAT_KEY
from app.queue.redis_client import check_redis, get_redis
from app.services.embeddings import embeddings_available

router = APIRouter(tags=["health"])


def _job_heartbeat() -> str | None:
    try:
        value = get_redis().get(HEARTBEAT_KEY)
        if value is None:
            return None
        if isinstance(value, bytes):
            return value.decode("utf-8")
        return str(value)
    except Exception:  # noqa: BLE001
        return None


@router.get("/health")
def health() -> dict:
    settings = get_settings()
    db_ok, db_detail = check_database()
    redis_ok, redis_detail = check_redis()

    if not langsmith_configured():
        langsmith_status = "disabled"
        langsmith_detail = "ok"
    else:
        ls_ok, ls_detail = check_langsmith()
        langsmith_status = "configured" if ls_ok else "error"
        langsmith_detail = ls_detail if not ls_ok else "ok"

    if not gemini_configured():
        gemini_status = "disabled"
        gemini_detail = "ok"
    else:
        gem_ok, gem_detail = check_gemini()
        gemini_status = "configured" if gem_ok else "error"
        gemini_detail = gem_detail if not gem_ok else "ok"

    if not openrouter_configured():
        openrouter_status = "disabled"
        openrouter_detail = "ok"
    else:
        or_ok, or_detail = check_openrouter()
        openrouter_status = "configured" if or_ok else "error"
        openrouter_detail = or_detail if not or_ok else "ok"

    all_ok = (
        db_ok
        and redis_ok
        and langsmith_status != "error"
        and gemini_status != "error"
        and openrouter_status != "error"
    )
    return {
        "status": "ok" if all_ok else "degraded",
        "app": settings.app_name,
        "env": settings.app_env,
        "database": "ok" if db_ok else "error",
        "database_detail": db_detail if not db_ok else "ok",
        "redis": "ok" if redis_ok else "error",
        "redis_detail": redis_detail if not redis_ok else "ok",
        "sentry": "configured" if sentry_enabled() else "disabled",
        "langsmith": langsmith_status,
        "langsmith_detail": langsmith_detail,
        "langsmith_project": settings.langsmith_project if langsmith_configured() else None,
        "gemini": gemini_status,
        "gemini_detail": gemini_detail,
        "openrouter": openrouter_status,
        "openrouter_detail": openrouter_detail,
        "embeddings": _embeddings_provider(),
        "job_heartbeat": _job_heartbeat(),
    }


def _embeddings_provider() -> str:
    """What duplicate-by-meaning checks really use right now (paid OpenRouter only if chosen)."""
    if settings_prefer_paid():
        return "openrouter"
    if not gemini_configured():
        return "disabled"
    return "gemini" if embeddings_available() else "paused (free allowance used up)"


def settings_prefer_paid() -> bool:
    return get_settings().embeddings_prefer == "openrouter" and openrouter_configured()
