"""Canonical website URL for exact duplicate detection."""

from __future__ import annotations

from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

_TRACKING_PREFIXES = ("utm_", "hsa_")
_TRACKING_KEYS = frozenset(
    {
        "fbclid",
        "gclid",
        "mc_cid",
        "mc_eid",
        "ref",
        "ref_src",
        "source",
        # affiliate / referral tags directories add to outgoing links
        "via",
        "aff",
        "aff_id",
        "affiliate",
        "affiliate_id",
        "fpr",
        "ref_id",
        "ref_code",
        "referral",
        "referral_code",
        "referrer",
        # ad-click ids
        "gad_source",
        "gbraid",
        "wbraid",
        "msclkid",
        "_gl",
        "igshid",
        "mkt_tok",
        "_hsenc",
        "_hsmi",
    }
)


def normalize_website_url(url: str) -> str | None:
    """Return a stable URL key, or None if not a usable http(s) link."""
    raw = (url or "").strip()
    if not raw:
        return None

    if "://" not in raw:
        raw = "https://" + raw

    try:
        parsed = urlparse(raw)
    except Exception:  # noqa: BLE001
        return None

    if parsed.scheme not in ("http", "https"):
        return None

    host = (parsed.hostname or "").lower().removeprefix("www.")
    if not host:
        return None

    # Drop HN comment/item pages as product URLs
    if host in {"news.ycombinator.com", "hn.algolia.com"}:
        return None

    path = parsed.path or ""
    if path == "/":
        path = ""
    elif path.endswith("/"):
        path = path.rstrip("/")

    query_pairs = []
    for key, value in parse_qsl(parsed.query, keep_blank_values=False):
        lower = key.lower()
        if lower in _TRACKING_KEYS or any(lower.startswith(p) for p in _TRACKING_PREFIXES):
            continue
        query_pairs.append((key, value))
    query = urlencode(query_pairs)

    # Always store as https without credentials/fragments/trailing root slash
    normalized = urlunparse(("https", host, path, "", query, ""))
    return normalized



def strip_tracking(url: str) -> str:
    """Remove tracking params (utm_*, ref, ...) but keep everything else as given."""
    try:
        parsed = urlparse(url.strip())
    except Exception:  # noqa: BLE001
        return url
    pairs = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=True)
        if k.lower() not in _TRACKING_KEYS
        and not any(k.lower().startswith(p) for p in _TRACKING_PREFIXES)
    ]
    return urlunparse(parsed._replace(query=urlencode(pairs), fragment=""))
