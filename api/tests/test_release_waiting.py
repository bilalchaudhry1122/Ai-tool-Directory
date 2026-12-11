"""Review-queue tools held back only by the trust bar go live once they meet it."""

from types import SimpleNamespace

import pytest

from app.services import pipeline

SETTINGS = {"auto_publish_enabled": True, "auto_publish_min_trust": 70}


class FakeQuery:
    def __init__(self, rows):
        self.rows = rows

    def join(self, *a, **k):
        return self

    def filter(self, *a, **k):
        return self

    def all(self):
        # The real query only returns trust "pass" tools at or above the bar.
        bar = self.bar
        return [(c, t) for c, t in self.rows if c.trust_status == "pass" and c.trust_score >= bar]


class FakeSession:
    def __init__(self, rows, bar):
        self.q = FakeQuery(rows)
        self.q.bar = bar

    def query(self, *a):
        return self.q


def _pair(name, score, reasons, outcome="review"):
    cand = SimpleNamespace(id=name, status="needs_review", trust_status="pass", trust_score=score,
                           decision={"outcome": outcome, "reasons": reasons, "ai_confidence": 1.0})
    tool = SimpleNamespace(name=name, status="needs_review", published_at=None)
    return cand, tool


@pytest.fixture
def logged(monkeypatch):
    calls = []
    monkeypatch.setattr(pipeline, "log_activity", lambda session, **kw: calls.append(kw))
    return calls


def test_trust_only_tool_is_published_with_reason(logged):
    cand, tool = _pair("New Tool", 77.0, ["Trust score 77 is below the publish bar of 80"])
    names = pipeline.release_waiting(FakeSession([(cand, tool)], 70), SETTINGS)
    assert names == ["New Tool"]
    assert tool.status == "published" and tool.published_at is not None
    assert cand.status == "published"
    assert cand.decision["outcome"] == "publish"
    assert "meets the publish bar of 70" in cand.decision["reasons"][0]
    assert cand.decision["earlier_reasons"] == ["Trust score 77 is below the publish bar of 80"]
    assert logged and logged[0]["action"] == "pipeline.publish" and logged[0]["actor"] == "system"


def test_other_reasons_stay_for_a_person(logged):
    rows = [
        _pair("Doubtful", 90.0, ["AI noted concerns: discontinued"]),
        _pair("Mixed", 75.0, ["AI confidence 60% is below 75%",
                              "Trust score 75 is below the publish bar of 80"]),
        _pair("Copied", 95.0, ["Description too close to the website's own text (23%)"]),
        _pair("No reasons", 95.0, []),
    ]
    assert pipeline.release_waiting(FakeSession(rows, 70), SETTINGS) == []
    assert all(t.status == "needs_review" for _, t in rows)
    assert not logged


def test_still_below_bar_or_auto_publish_off(logged):
    cand, tool = _pair("Low", 66.0, ["Trust score 66 is below the publish bar of 80"])
    assert pipeline.release_waiting(FakeSession([(cand, tool)], 70), SETTINGS) == []
    cand2, tool2 = _pair("Fine", 78.0, ["Trust score 78 is below the publish bar of 80"])
    off = SETTINGS | {"auto_publish_enabled": False}
    assert pipeline.release_waiting(FakeSession([(cand2, tool2)], 70), off) == []
    assert tool.status == tool2.status == "needs_review"
