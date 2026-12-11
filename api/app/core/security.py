"""Password hashing (scrypt, stdlib) and admin JWTs."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import time

import jwt

from app.core.config import get_settings

_N, _R, _P = 2**14, 8, 1
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    b64 = lambda raw: base64.b64encode(raw).decode()  # noqa: E731
    return f"scrypt${_N}${_R}${_P}${b64(salt)}${b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt_b64, hash_b64 = stored.split("$")
        if scheme != "scrypt":
            return False
        expected = base64.b64decode(hash_b64)
        digest = hashlib.scrypt(
            password.encode(),
            salt=base64.b64decode(salt_b64),
            n=int(n), r=int(r), p=int(p), dklen=len(expected),
        )
        return hmac.compare_digest(digest, expected)
    except Exception:  # noqa: BLE001 — malformed hash must never raise
        return False


def create_admin_token(email: str) -> tuple[str, int]:
    settings = get_settings()
    ttl = settings.admin_token_ttl_minutes * 60
    now = int(time.time())
    token = jwt.encode(
        {"sub": email, "role": "admin", "iat": now, "exp": now + ttl},
        settings.jwt_secret,
        algorithm=ALGORITHM,
    )
    return token, ttl


def decode_admin_token(token: str) -> str | None:
    secret = get_settings().jwt_secret
    if not secret:
        return None
    try:
        payload = jwt.decode(token, secret, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        return None
    return payload.get("sub") if payload.get("role") == "admin" else None
