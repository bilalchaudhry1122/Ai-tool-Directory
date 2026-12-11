"""Decision engine: publish / review / reject from trust + AI listing. Pure function."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

MIN_PUBLISH_CONFIDENCE = 0.75
MIN_REJECT_CONFIDENCE = 0.7
MAX_COPY_RATIO = 0.15


@dataclass
class Decision:
    outcome: str  # publish | review | reject
    reasons: list[str] = field(default_factory=list)
    automatic: bool = True  # False when a switch in Settings held it back for review

    def as_dict(self) -> dict:
        return {"outcome": self.outcome, "reasons": self.reasons, "automatic": self.automatic}


def copy_ratio(generated: str, source: str, n: int = 7) -> float:
    """Share of the generated text's n-word runs that also appear in the source text."""
    def grams(text: str) -> set[tuple[str, ...]]:
        words = re.findall(r"[a-z0-9']+", text.lower())
        return {tuple(words[i : i + n]) for i in range(len(words) - n + 1)}

    gen = grams(generated)
    if not gen:
        return 0.0
    return round(len(gen & grams(source)) / len(gen), 3)


def decide(
    *,
    trust_status: str | None,
    trust_score: float | None,
    listing: dict | None,
    copied: float,
    settings: dict,
) -> Decision:
    """`listing` is the AI output as a dict, or None if the website could not be read."""
    score = trust_score if trust_score is not None else 0.0
    min_trust = float(settings["auto_publish_min_trust"])
    max_reject = float(settings["auto_reject_max_trust"])

    if trust_status == "fail":
        verdict = Decision("reject", ["Trust check failed (risky website)"])
    elif listing is None:
        verdict = Decision("review", ["Website could not be read automatically"])
    else:
        conf = float(listing.get("confidence") or 0)
        flags = [f for f in (listing.get("red_flags") or []) if f.strip()]
        if not listing.get("is_ai_tool") and conf >= MIN_REJECT_CONFIDENCE:
            verdict = Decision("reject", ["Not an AI tool"])
        elif not listing.get("is_product") and conf >= MIN_REJECT_CONFIDENCE:
            verdict = Decision("reject", ["Not a product page (article, blog, error or parked page)"])
        elif score < max_reject:
            verdict = Decision("reject", [f"Trust score {score:.0f} is below {max_reject:.0f}"])
        else:
            reasons = []
            if flags:
                reasons.append("AI noted concerns: " + "; ".join(flags[:3]))
            if copied >= MAX_COPY_RATIO:
                reasons.append(f"Description too close to the website's own text ({copied:.0%})")
            if trust_status != "pass" or score < min_trust:
                reasons.append(f"Trust score {score:.0f} is below the publish bar of {min_trust:.0f}")
            if conf < MIN_PUBLISH_CONFIDENCE:
                reasons.append(f"AI confidence {conf:.0%} is below {MIN_PUBLISH_CONFIDENCE:.0%}")
            verdict = Decision("review", reasons) if reasons else Decision(
                "publish", [f"Trust {score:.0f}, AI confidence {conf:.0%}, no concerns"]
            )

    if verdict.outcome == "publish" and not settings.get("auto_publish_enabled"):
        return Decision("review", verdict.reasons + ["Auto-publish is off in Settings"], automatic=False)
    if verdict.outcome == "reject" and not settings.get("auto_reject_enabled"):
        return Decision("review", verdict.reasons + ["Auto-reject is off in Settings"], automatic=False)
    return verdict
