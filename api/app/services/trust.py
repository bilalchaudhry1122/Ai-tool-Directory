"""Trust checks: weighted 0-100 score from independent signals.

A signal score is 0..1, or None when it could not be measured (excluded from the
weighted average rather than counted as a failure). Safe Browsing hits are a hard fail.
"""

from __future__ import annotations

import asyncio
import logging
import math
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models.candidate import Candidate
from app.db.session import get_engine, run_db
from app.services.fetcher import FetchResult, fetch_page, user_agent

logger = logging.getLogger("services.trust")

PASS_THRESHOLD = 65.0
FAIL_THRESHOLD = 40.0

# Hosting platforms: domain age says nothing about the tool itself.
PLATFORM_SUFFIXES = (
    "vercel.app", "netlify.app", "github.io", "pages.dev", "herokuapp.com",
    "onrender.com", "fly.dev", "streamlit.app", "hf.space", "huggingface.co",
    "replit.app", "repl.co", "web.app", "firebaseapp.com", "framer.website",
    "notion.site", "gitlab.io", "railway.app",
)
_SECOND_LEVEL = {"co", "com", "org", "net", "gov", "ac", "edu"}


@dataclass
class Signal:
    name: str
    weight: float
    score: float | None  # 0..1 or None = unavailable
    detail: str = ""


@dataclass
class TrustResult:
    score: float | None
    status: str  # pass | grey | fail | manual
    breakdown: dict
    robots_allowed: bool | None


def registrable_domain(host: str) -> str:
    labels = host.lower().strip(".").split(".")
    if len(labels) <= 2:
        return ".".join(labels)
    if len(labels[-1]) == 2 and labels[-2] in _SECOND_LEVEL:
        return ".".join(labels[-3:])
    return ".".join(labels[-2:])


def is_platform_host(host: str) -> bool:
    host = host.lower()
    return any(host == s or host.endswith("." + s) for s in PLATFORM_SUFFIXES)


def github_repo_from_url(url: str) -> tuple[str, str] | None:
    parsed = urlparse(url)
    if (parsed.hostname or "").lower() not in {"github.com", "www.github.com"}:
        return None
    parts = [p for p in parsed.path.split("/") if p]
    return (parts[0], parts[1].removesuffix(".git")) if len(parts) >= 2 else None


# ---- pure scoring -------------------------------------------------------------

def score_age_days(days: float) -> float:
    if days >= 730:
        return 1.0
    if days >= 365:
        return 0.8
    if days >= 90:
        return 0.5
    if days >= 30:
        return 0.3
    return 0.1


def score_github(stars: int, age_days: float, pushed_days: float) -> float:
    star_score = min(1.0, math.log10(stars + 1) / 2)  # 99 stars ~= 1.0
    age_score = score_age_days(age_days)
    activity = 1.0 if pushed_days <= 90 else 0.5 if pushed_days <= 365 else 0.2
    return round((star_score + age_score + activity) / 3, 3)


def score_content(fetch: FetchResult) -> tuple[float, str]:
    if not fetch.ok:
        return 0.0, f"unreachable ({fetch.error or fetch.status_code})"
    parts = 0.0
    if fetch.meta.get("title"):
        parts += 0.25
    if len(fetch.text) > 300:
        parts += 0.25
    links = fetch.meta.get("links", {})
    for key in ("privacy", "terms", "contact", "pricing"):
        if links.get(key):
            parts += 0.125
    return min(1.0, parts), "ok"


def combine(signals: list[Signal]) -> float | None:
    measured = [s for s in signals if s.score is not None]
    total = sum(s.weight for s in measured)
    if total == 0:
        return None
    return round(100 * sum(s.weight * s.score for s in measured) / total, 1)


def decide_status(score: float | None, *, flagged: bool, robots_allowed: bool | None) -> str:
    if flagged:
        return "fail"
    if robots_allowed is False:
        return "manual"
    if score is None:
        return "manual"
    if score >= PASS_THRESHOLD:
        return "pass"
    if score < FAIL_THRESHOLD:
        return "fail"
    return "grey"


# ---- network signals ----------------------------------------------------------

async def _domain_age_days(domain: str) -> float | None:
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            resp = await client.get(f"https://rdap.org/domain/{domain}")
        if resp.status_code != 200:
            return None
        for event in resp.json().get("events", []):
            if event.get("eventAction") == "registration":
                created = datetime.fromisoformat(event["eventDate"].replace("Z", "+00:00"))
                return (datetime.now(timezone.utc) - created).days
    except Exception:  # noqa: BLE001
        logger.info("rdap lookup failed for %s", domain)
    return None


async def _safe_browsing_flagged(url: str) -> bool | None:
    key = get_settings().google_safe_browsing_api_key
    if not key:
        return None
    body = {
        "client": {"clientId": "ai-tools-directory", "clientVersion": "0.1"},
        "threatInfo": {
            "threatTypes": [
                "MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE",
                "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            "platformTypes": ["ANY_PLATFORM"],
            "threatEntryTypes": ["URL"],
            "threatEntries": [{"url": url}],
        },
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://safebrowsing.googleapis.com/v4/threatMatches:find",
                params={"key": key},
                json=body,
            )
        if resp.status_code != 200:
            return None
        return bool(resp.json().get("matches"))
    except Exception:  # noqa: BLE001
        return None


def repo_meta(data: dict) -> dict:
    """The public facts shown for a GitHub repository (from the GitHub REST API)."""
    owner = data.get("owner") or {}
    license_id = (data.get("license") or {}).get("spdx_id")
    avatar = owner.get("avatar_url") or ""
    return {
        "full_name": data.get("full_name"),
        "owner": owner.get("login"),
        "avatar_url": avatar if avatar.startswith("https://") else None,
        "stars": int(data.get("stargazers_count") or 0),
        "forks": int(data.get("forks_count") or 0),
        "language": data.get("language"),
        "license": license_id if license_id and license_id != "NOASSERTION" else None,
        "topics": list(data.get("topics") or [])[:8],
        "created_at": data.get("created_at"),
        "pushed_at": data.get("pushed_at"),
        "archived": bool(data.get("archived")),
    }


async def fetch_repo(owner: str, repo: str) -> dict | None:
    """GitHub API data for owner/repo, or None (not found, rate-limited, network error)."""
    token = get_settings().github_token
    headers = {"Accept": "application/vnd.github+json", "User-Agent": user_agent()}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        async with httpx.AsyncClient(timeout=15.0, headers=headers) as client:
            resp = await client.get(f"https://api.github.com/repos/{owner}/{repo}")
    except Exception:  # noqa: BLE001
        return None
    return resp.json() if resp.status_code == 200 else None


async def _github_signal(owner: str, repo: str) -> tuple[float | None, str, dict | None]:
    data = await fetch_repo(owner, repo)
    if data is None:
        return None, "github unavailable", None
    try:
        now = datetime.now(timezone.utc)

        def _days(key: str) -> float:
            return (now - datetime.fromisoformat(data[key].replace("Z", "+00:00"))).days

        meta = repo_meta(data)
        score = score_github(meta["stars"], _days("created_at"), _days("pushed_at"))
        return score, f"{meta['stars']} stars", meta
    except Exception:  # noqa: BLE001
        return None, "github error", None


# ---- orchestration ------------------------------------------------------------

MAX_CHECK_TRIES = 3  # temporary failures are retried on later runs before a verdict is saved


class TemporaryCheckError(Exception):
    """The site could not be checked right now (robots.txt unreadable, timeout, server error)."""


def is_temporary_failure(fetch) -> bool:
    if fetch.error in ("robots_unavailable", "timeout"):
        return True
    return fetch.error is None and (fetch.status_code or 0) >= 500


async def check_url(url: str, *, final: bool = True) -> TrustResult:
    """Score a website. With final=False a temporary failure raises TemporaryCheckError
    instead of returning a (misleadingly low) score, so the caller can try again later."""
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    signals: list[Signal] = [
        Signal("https", 10, 1.0 if parsed.scheme == "https" else 0.0, parsed.scheme)
    ]

    fetch_task = asyncio.create_task(fetch_page(url))
    sb_task = asyncio.create_task(_safe_browsing_flagged(url))
    repo = github_repo_from_url(url)

    age_task = None
    if repo is None and host and not is_platform_host(host):
        age_task = asyncio.create_task(_domain_age_days(registrable_domain(host)))
    gh_task = asyncio.create_task(_github_signal(*repo)) if repo else None

    fetch = await fetch_task
    flagged = await sb_task
    if not final and not flagged and is_temporary_failure(fetch):
        for task in (age_task, gh_task):
            if task is not None:
                task.cancel()
        raise TemporaryCheckError(fetch.error or f"HTTP {fetch.status_code}")

    if fetch.robots_allowed is False:
        signals.append(Signal("reachable", 20, None, "robots_disallowed"))
        signals.append(Signal("content", 20, None, "robots_disallowed"))
    else:
        signals.append(
            Signal("reachable", 20, 1.0 if fetch.ok else 0.0, str(fetch.error or fetch.status_code))
        )
        content_score, detail = score_content(fetch)
        signals.append(Signal("content", 20, content_score, detail))

    if age_task is not None:
        days = await age_task
        signals.append(
            Signal("domain_age", 15, None if days is None else score_age_days(days),
                   "unknown" if days is None else f"{int(days)} days")
        )
    meta = None
    if gh_task is not None:
        gh_score, detail, meta = await gh_task
        signals.append(Signal("github_repo", 25, gh_score, detail))

    signals.append(
        Signal("safe_browsing", 25, None if flagged is None else (0.0 if flagged else 1.0),
               "not configured" if flagged is None else ("FLAGGED" if flagged else "clean"))
    )

    score = combine(signals)
    status = decide_status(score, flagged=bool(flagged), robots_allowed=fetch.robots_allowed)
    return TrustResult(
        score=0.0 if flagged else score,
        status=status,
        breakdown={"signals": [asdict(s) for s in signals], "flagged": bool(flagged)}
        | ({"repo": meta} if meta else {}),
        robots_allowed=fetch.robots_allowed,
    )


def _save_retry(engine, cid, tries: int, error: str) -> None:
    with Session(engine) as session:
        cand = session.get(Candidate, cid)
        if cand is not None:  # stays unchecked; picked up again next run
            cand.trust_breakdown = {"check_tries": tries, "last_error": error}
            session.commit()


def _save_result(engine, cid, result: TrustResult) -> bool:
    with Session(engine) as session:
        cand = session.get(Candidate, cid)
        if cand is None:
            return False
        cand.trust_score = result.score
        cand.trust_status = result.status
        cand.trust_breakdown = result.breakdown
        cand.robots_allowed = result.robots_allowed
        cand.trust_checked_at = datetime.now(timezone.utc)
        session.commit()
    return True


async def run_trust_checks(limit: int = 25, *, concurrency: int = 5) -> dict:
    """Check the newest listings first (directory date, else when found) that have no result yet."""
    engine = get_engine()
    with Session(engine) as session:
        rows = (
            session.query(Candidate.id, Candidate.website_url, Candidate.trust_breakdown)
            .filter(Candidate.trust_status.is_(None), Candidate.status == "candidate")
            .order_by(func.coalesce(Candidate.listed_at, Candidate.found_at).desc())
            .limit(limit)
            .all()
        )

    sem = asyncio.Semaphore(concurrency)
    counts = {"checked": 0, "pass": 0, "grey": 0, "fail": 0, "manual": 0, "errors": 0, "retry_later": 0}

    async def _one(cid, url: str, breakdown: dict | None) -> None:
        tries = int((breakdown or {}).get("check_tries", 0))
        async with sem:
            try:
                result = await check_url(url, final=tries + 1 >= MAX_CHECK_TRIES)
            except TemporaryCheckError as exc:
                await run_db(_save_retry, engine, cid, tries + 1, str(exc)[:100])
                counts["retry_later"] += 1
                return
            except Exception:  # noqa: BLE001
                logger.exception("trust check failed for %s", url)
                counts["errors"] += 1
                return
        if not await run_db(_save_result, engine, cid, result):
            return
        counts["checked"] += 1
        counts[result.status] += 1

    await asyncio.gather(*(_one(cid, url, bd) for cid, url, bd in rows))
    return counts
