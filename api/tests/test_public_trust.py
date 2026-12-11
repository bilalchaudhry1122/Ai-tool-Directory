"""The website checks a listing page shows (api/public.py trust_signals)."""

from app.api.public import trust_signals
from app.db.models.tool import Tool


def _tool(signals):
    return Tool(name="X", website_url="https://x.ai", website_url_normalized="x.ai",
                trust_breakdown={"signals": signals, "flagged": False, "repo": {"stars": 5}})


def test_trust_signals_keeps_known_checks_without_internal_details():
    t = _tool([
        {"name": "https", "weight": 10, "score": 1.0, "detail": "https"},
        {"name": "reachable", "weight": 20, "score": 1.0, "detail": "200"},
        {"name": "content", "weight": 20, "score": 0.875, "detail": "ok"},
        {"name": "domain_age", "weight": 15, "score": 0.1, "detail": "11 days"},
        {"name": "safe_browsing", "weight": 25, "score": None, "detail": "not configured"},
        {"name": "something_new", "weight": 5, "score": 1.0, "detail": "secret"},
    ])
    out = trust_signals(t)
    assert [s["name"] for s in out] == ["https", "reachable", "content", "domain_age", "safe_browsing"]
    assert out[2] == {"name": "content", "score": 0.88}
    assert out[3] == {"name": "domain_age", "score": 0.1, "days": 11}
    assert out[4] == {"name": "safe_browsing", "score": None, "skipped": "not_configured"}
    assert all("weight" not in s and "detail" not in s for s in out)


def test_trust_signals_github_and_skipped_reasons():
    t = _tool([
        {"name": "reachable", "weight": 20, "score": None, "detail": "robots_disallowed"},
        {"name": "domain_age", "weight": 15, "score": None, "detail": "unknown"},
        {"name": "github_repo", "weight": 25, "score": 0.733, "detail": "120 stars"},
    ])
    out = trust_signals(t)
    assert out[0]["skipped"] == "robots"
    assert out[1] == {"name": "domain_age", "score": None, "skipped": "unknown"}
    assert out[2] == {"name": "github_repo", "score": 0.73, "stars": 120}


def test_trust_signals_without_breakdown():
    assert trust_signals(Tool(name="X", website_url="https://x.ai", website_url_normalized="x.ai")) == []
