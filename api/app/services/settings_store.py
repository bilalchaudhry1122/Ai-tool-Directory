"""Runtime settings in `app_settings` with safe defaults (all automation OFF)."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.db.models.app_setting import AppSetting

DEFAULTS: dict = {
    "pipeline_enabled": False,       # AI listing pipeline runs
    "auto_publish_enabled": False,   # if False, everything goes to the review queue
    "auto_reject_enabled": False,
    "auto_publish_min_trust": 80,
    "auto_reject_max_trust": 40,
    "daily_ai_cap_usd": 1.0,
    "monthly_ai_cap_usd": 10.0,    # every AI job stops for the month when reached
    "blog_ai_reserve_usd": 1.0,     # of the monthly cap, kept for blog posts and guides
    "blog_enabled": False,           # the robot writes news roundups for the blog keywords
    "blog_auto_publish": False,      # if False, every post waits in admin Blog for approval
    "blog_posts_per_day": 2,         # published + waiting drafts per day (failed attempts not counted)
}

_TYPES = {k: type(v) for k, v in DEFAULTS.items()}


def get_all(session: Session) -> dict:
    values = dict(DEFAULTS)
    for row in session.query(AppSetting).all():
        if row.key in DEFAULTS:
            values[row.key] = row.value
    return values


def get_value(session: Session, key: str):
    row = session.get(AppSetting, key)
    return row.value if row is not None else DEFAULTS[key]


def validate(updates: dict) -> dict:
    """Return cleaned updates; raise ValueError on unknown key or bad type/range."""
    clean: dict = {}
    for key, value in updates.items():
        if key not in DEFAULTS:
            raise ValueError(f"unknown setting: {key}")
        expected = _TYPES[key]
        if expected is bool:
            if not isinstance(value, bool):
                raise ValueError(f"{key} must be true/false")
        elif not isinstance(value, (int, float)) or isinstance(value, bool):
            raise ValueError(f"{key} must be a number")
        elif key.endswith("_trust") and not 0 <= value <= 100:
            raise ValueError(f"{key} must be 0-100")
        elif key.endswith("_usd") and not 0 <= value <= 1000:
            raise ValueError(f"{key} must be 0-1000")
        elif key == "blog_posts_per_day" and (value != int(value) or not 0 <= value <= 10):
            raise ValueError("blog_posts_per_day must be a whole number 0-10")
        clean[key] = value
    return clean


def set_values(session: Session, updates: dict) -> dict:
    for key, value in validate(updates).items():
        session.merge(AppSetting(key=key, value=value))
    session.commit()
    return get_all(session)
