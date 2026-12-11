from app.services.decision import copy_ratio, decide
from app.services.pipeline import clean_listing

ON = {"auto_publish_min_trust": 75, "auto_reject_max_trust": 40,
      "auto_publish_enabled": True, "auto_reject_enabled": True}
OFF = ON | {"auto_publish_enabled": False, "auto_reject_enabled": False}
GOOD = {"is_ai_tool": True, "is_product": True, "confidence": 0.9, "red_flags": []}


def d(**kw):
    args = {"trust_status": "pass", "trust_score": 85, "listing": GOOD, "copied": 0.0, "settings": ON}
    return decide(**(args | kw))


def test_publish_when_everything_good():
    assert d().outcome == "publish"


def test_switches_off_send_to_review():
    r = d(settings=OFF)
    assert r.outcome == "review" and not r.automatic
    assert d(settings=OFF, trust_status="fail").outcome == "review"


def test_reject_rules():
    assert d(trust_status="fail").outcome == "reject"
    assert d(listing=GOOD | {"is_ai_tool": False}).outcome == "reject"
    assert d(listing=GOOD | {"is_product": False}).outcome == "reject"
    assert d(trust_score=20, trust_status="grey").outcome == "reject"


def test_review_rules():
    assert d(listing=None).outcome == "review"
    assert d(listing=GOOD | {"red_flags": ["looks like a crypto scheme"]}).outcome == "review"
    assert d(copied=0.4).outcome == "review"
    assert d(trust_status="grey", trust_score=60).outcome == "review"
    assert d(listing=GOOD | {"confidence": 0.5}).outcome == "review"
    # unsure "not AI" verdicts are not auto-rejected
    assert d(listing=GOOD | {"is_ai_tool": False, "confidence": 0.5}).outcome == "review"


def test_copy_ratio():
    src = "Ollama lets you run large language models locally on your own computer with one command"
    assert copy_ratio(src, src) == 1.0
    assert copy_ratio("A desktop app for running open models offline without any cloud account", src) == 0.0


def test_clean_listing_coerces():
    out = clean_listing({"category": "weird", "price_type": "cheap", "tags": [" A ", ""], "confidence": 3})
    assert out["category"] == "other" and out["price_type"] == "unknown"
    assert out["tags"] == ["a"] and out["confidence"] == 1.0
