"""Single-admin login + bearer-token guard for /admin routes."""

from __future__ import annotations

import hmac
import time
from collections import defaultdict

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.security import create_admin_token, decode_admin_token, verify_password

router = APIRouter(prefix="/admin", tags=["admin-auth"])

MAX_FAILS = 5
WINDOW_SECONDS = 15 * 60
_fails: dict[str, list[float]] = defaultdict(list)

# Valid scrypt hash of a random value: burns equal time when the email is wrong.
_DUMMY_HASH = (
    "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$"
    "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
)


class LoginIn(BaseModel):
    email: str
    password: str


def _recent_fails(key: str) -> list[float]:
    cutoff = time.time() - WINDOW_SECONDS
    _fails[key] = [t for t in _fails[key] if t > cutoff]
    return _fails[key]


@router.post("/login")
def login(body: LoginIn) -> dict:
    settings = get_settings()
    if not (settings.admin_email and settings.admin_password_hash and settings.jwt_secret):
        raise HTTPException(503, "Admin login is not configured")

    # One shared bucket: single-admin app, and callers arrive via the website server.
    if len(_recent_fails("login")) >= MAX_FAILS:
        raise HTTPException(429, "Too many failed attempts. Try again later.")

    email_ok = hmac.compare_digest(
        body.email.strip().lower().encode(), settings.admin_email.strip().lower().encode()
    )
    pw_ok = verify_password(
        body.password, settings.admin_password_hash if email_ok else _DUMMY_HASH
    )
    if not (email_ok and pw_ok):
        _fails["login"].append(time.time())
        raise HTTPException(401, "Invalid email or password")

    _fails["login"].clear()
    token, ttl = create_admin_token(settings.admin_email.strip().lower())
    return {"token": token, "expires_in": ttl}


def require_admin(authorization: str | None = Header(default=None)) -> str:
    """Dependency: returns the admin email or raises 401."""
    if authorization and authorization.lower().startswith("bearer "):
        email = decode_admin_token(authorization[7:].strip())
        if email:
            return email
    raise HTTPException(401, "Not authenticated", headers={"WWW-Authenticate": "Bearer"})
