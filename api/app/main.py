"""AI Tools Directory API — Day 1 skeleton."""

from fastapi import FastAPI

from app.api.admin import router as admin_router
from app.api.admin_auth import router as admin_auth_router
from app.api.blog import admin_router as blog_admin_router
from app.api.blog import media_router as blog_media_router
from app.api.blog import public_router as blog_public_router
from app.api.discovery import router as discovery_router
from app.api.health import router as health_router
from app.api.public import router as public_router
from app.core.config import get_settings
from app.core.langsmith_client import init_langsmith
from app.core.sentry import init_sentry

settings = get_settings()
init_sentry(component="api")
init_langsmith()

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Phase 1 MVP engine. Week 1: HN discovery into candidates.",
)

app.include_router(health_router)
app.include_router(discovery_router)
app.include_router(admin_auth_router)
app.include_router(admin_router)
app.include_router(blog_admin_router)
app.include_router(public_router)
app.include_router(blog_public_router)
app.include_router(blog_media_router)


@app.get("/")
def root() -> dict:
    return {
        "message": "AI Tools Directory API",
        "docs": "/docs",
        "health": "/health",
    }
