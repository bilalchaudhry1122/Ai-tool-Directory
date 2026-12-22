import time

import pytest
from fastapi.testclient import TestClient

from app.api import admin_auth
from app.core.config import get_settings
from app.core.security import hash_password, verify_password
from app.services import settings_store

PASSWORD = "correct-horse-battery"


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setenv("ADMIN_EMAIL", "Admin@Example.com")
    monkeypatch.setenv("ADMIN_PASSWORD_HASH", hash_password(PASSWORD))
    monkeypatch.setenv("JWT_SECRET", "test-secret-test-secret-test-secret")
    get_settings.cache_clear()
    admin_auth._fails.clear()
    from app.main import app

    yield TestClient(app)
    get_settings.cache_clear()


def test_hash_roundtrip():
    stored = hash_password(PASSWORD)
    assert verify_password(PASSWORD, stored)
    assert not verify_password("wrong", stored)
    assert not verify_password(PASSWORD, "garbage")


def test_dummy_hash_is_valid_scrypt():
    started = time.perf_counter()
    assert not verify_password("x", admin_auth._DUMMY_HASH)
    assert time.perf_counter() - started > 0.01  # actually ran scrypt, not an early exit


def test_admin_requires_token(client):
    assert client.get("/admin/overview").status_code == 401
    assert client.get("/admin/candidates", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_auto_seo_requires_token(client):
    # It can spend AI calls, so only the admin may use it.
    body = {"title": "t", "content": {"intro": "", "points": [], "takeaway": "", "faq": []}}
    path = "/admin/blog/posts/00000000-0000-0000-0000-000000000000/auto-seo"
    assert client.post(path, json=body).status_code == 401


@pytest.mark.parametrize("path", ["/sources", "/candidates", "/source-runs"])
def test_discovery_endpoints_require_token(client, path):
    # These list unchecked and rejected sites (some unsafe) and internal errors.
    assert client.get(path).status_code == 401


def test_login_and_token(client):
    r = client.post("/admin/login", json={"email": "admin@example.com", "password": PASSWORD})
    assert r.status_code == 200 and r.json()["token"]
    assert client.post("/admin/login", json={"email": "admin@example.com", "password": "bad"}).status_code == 401
    assert client.post("/admin/login", json={"email": "other@x.com", "password": PASSWORD}).status_code == 401


def test_login_lockout(client):
    for _ in range(admin_auth.MAX_FAILS):
        client.post("/admin/login", json={"email": "admin@example.com", "password": "bad"})
    r = client.post("/admin/login", json={"email": "admin@example.com", "password": PASSWORD})
    assert r.status_code == 429


def test_login_unconfigured_returns_503(monkeypatch):
    monkeypatch.setenv("ADMIN_EMAIL", "")
    monkeypatch.setenv("ADMIN_PASSWORD_HASH", "")
    monkeypatch.setenv("JWT_SECRET", "")
    get_settings.cache_clear()
    from app.main import app

    r = TestClient(app).post("/admin/login", json={"email": "a@b.c", "password": "x"})
    assert r.status_code == 503
    get_settings.cache_clear()


def test_settings_validation():
    assert settings_store.validate({"pipeline_enabled": True}) == {"pipeline_enabled": True}
    for bad in ({"nope": 1}, {"pipeline_enabled": "yes"}, {"auto_publish_min_trust": 140},
                {"daily_ai_cap_usd": True}):
        with pytest.raises(ValueError):
            settings_store.validate(bad)


def test_review_draft_requires_token(client):
    # It spends AI calls, so only the admin may use it.
    assert client.post("/admin/candidates/00000000-0000-0000-0000-000000000000/draft").status_code == 401
