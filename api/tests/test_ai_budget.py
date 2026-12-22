import pytest

from app.services import llm, settings_store
from app.services.llm import ai_budget, log_embedding_call

SETTINGS = {"daily_ai_cap_usd": 1.0, "monthly_ai_cap_usd": 10.0, "blog_ai_reserve_usd": 1.0}


def spent(monkeypatch, today: float, month: float):
    monkeypatch.setattr(llm, "spent_today_and_month", lambda session: (today, month))


def test_room_left(monkeypatch):
    spent(monkeypatch, 0.2, 3.0)
    b = ai_budget(None, SETTINGS)
    assert b.status is None and b.left_usd == pytest.approx(1.0 - 0.2 - 1 / 30)


def test_month_cap_stops_listings_but_keeps_the_blog_reserve(monkeypatch):
    spent(monkeypatch, 0.1, 9.2)  # 0.8 left this month, 1.0 of it kept for the blog
    listing = ai_budget(None, SETTINGS)
    assert listing.status == "monthly_cap_reached" and "kept for blog" in listing.reason
    assert ai_budget(None, SETTINGS, blog=True).status is None


def test_month_cap_stops_the_blog_too(monkeypatch):
    spent(monkeypatch, 0.0, 10.0)
    assert ai_budget(None, SETTINGS, blog=True).status == "monthly_cap_reached"


def test_daily_cap(monkeypatch):
    spent(monkeypatch, 0.98, 4.0)  # under the day cap, but inside the blog's daily share
    assert ai_budget(None, SETTINGS).status == "daily_cap_reached"
    assert ai_budget(None, SETTINGS, blog=True).status is None
    spent(monkeypatch, 1.0, 4.0)
    assert ai_budget(None, SETTINGS, blog=True).status == "daily_cap_reached"


def test_zero_cap_stops_everything(monkeypatch):
    spent(monkeypatch, 0.0, 0.0)
    assert ai_budget(None, SETTINGS | {"monthly_ai_cap_usd": 0}, blog=True).status == "monthly_cap_reached"


def test_money_settings_are_validated():
    assert settings_store.validate({"monthly_ai_cap_usd": 10}) == {"monthly_ai_cap_usd": 10}
    for bad in ({"monthly_ai_cap_usd": -1}, {"blog_ai_reserve_usd": 5000}, {"monthly_ai_cap_usd": "10"}):
        with pytest.raises(ValueError):
            settings_store.validate(bad)


def test_embedding_cost_is_recorded():
    class Session:
        def __init__(self):
            self.added = []

        def add(self, row):
            self.added.append(row)

    s = Session()
    log_embedding_call(s, ["x" * 400] * 10, provider="gemini", model="gemini-embedding-001")
    row = s.added[0]
    assert row.task == "embedding" and row.input_tokens == 1010 and float(row.cost_usd) == pytest.approx(0.000152, abs=1e-6)
