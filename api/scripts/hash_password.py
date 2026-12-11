"""Generate ADMIN_PASSWORD_HASH and JWT_SECRET lines for api/.env.

Usage: python scripts/hash_password.py   (prompts for the password; nothing is stored)
"""

from __future__ import annotations

import getpass
import secrets

from app.core.security import hash_password

password = getpass.getpass("Admin password: ")
if len(password) < 12:
    raise SystemExit("Use at least 12 characters.")
print(f"ADMIN_PASSWORD_HASH={hash_password(password)}")
print(f"JWT_SECRET={secrets.token_urlsafe(48)}")
