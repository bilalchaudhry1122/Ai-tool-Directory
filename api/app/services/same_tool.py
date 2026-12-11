"""One rule for "is this the same tool?", used by ingest, the pipeline and publishing.

Two finds are the same tool when either
  1. their `dedupe_key` matches: host without www + path, where a home-page-like path
     ("/", "/en", "/home", "/index.html" ...) collapses to just the host and tracking /
     affiliate tags are dropped; or
  2. they live on the same website (ignoring app./get./try. style subdomains) AND have
     the same name once spacing, punctuation and a trailing "AI"/".io"/"App" are ignored.

Rule 2 is skipped on shared platforms (GitHub, app stores, Hugging Face ...) where many
unrelated products sit on one host and two of them can share a name.
"""

from __future__ import annotations

import re
import unicodedata
from urllib.parse import urlparse

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models.tool import Tool
from app.sources.url_normalize import normalize_website_url

# Hosts that hold many different products; identity is the path, never the name.
PLATFORM_HOSTS = frozenset({
    "github.com", "gitlab.com", "bitbucket.org", "huggingface.co", "codeberg.org",
    "apps.apple.com", "play.google.com", "chromewebstore.google.com", "chrome.google.com",
    "addons.mozilla.org", "microsoftedge.microsoft.com", "marketplace.visualstudio.com",
    "npmjs.com", "pypi.org", "crates.io", "pkg.go.dev", "hub.docker.com",
    "producthunt.com", "medium.com", "substack.com", "notion.site", "sites.google.com",
    "docs.google.com", "youtube.com", "vercel.app", "netlify.app", "github.io",
    "pages.dev", "replit.app", "streamlit.app", "gradio.live", "web.app", "herokuapp.com",
    "itch.io", "gumroad.com", "wordpress.com", "framer.website", "bubbleapps.io",
})
# How many path segments identify a product on code hosts (owner/repo).
_PATH_DEPTH = {"github.com": 2, "gitlab.com": 2, "bitbucket.org": 2, "codeberg.org": 2}
# Paths that are just the home page in another form ("/en", "/en-us", "/home", "/index.html").
# Only real language codes: "/ai" or "/go" can be a separate product on the same site.
_LANGS = ("en|de|fr|es|it|pt|nl|ja|ko|zh|ru|pl|tr|sv|da|fi|no|nb|cs|ar|hi|id|vi|th|uk|he|el|ro|hu")
_HOME_PATHS = re.compile(
    rf"^/?(?:(?:{_LANGS})(?:[-_][a-z]{{2,4}})?|home|index(?:\.html?|\.php)?|welcome)?/?$", re.I
)
# Subdomains that point at the same product as the bare domain.
_SAME_SITE_LABELS = frozenset({"www", "app", "get", "try", "use", "beta", "go", "my", "web", "en"})
_NAME_TAIL = re.compile(r"[\s._\-]+(ai|app|io|hq|inc|com|co|labs?)$")


def _platform(host: str) -> str | None:
    for p in PLATFORM_HOSTS:
        if host == p or host.endswith("." + p):
            return p
    return None


def dedupe_key(url: str | None) -> str | None:
    """Stable identity of a tool's website, e.g. 'zocks.io' or 'github.com/owner/repo'."""
    normalized = normalize_website_url(url or "")
    if not normalized:
        return None
    parsed = urlparse(normalized)
    host = (parsed.hostname or "").lower()
    path = (parsed.path or "").lower().rstrip("/")
    platform = _platform(host)
    if platform in _PATH_DEPTH:
        path = "/" + "/".join([p for p in path.split("/") if p][: _PATH_DEPTH[platform]])
        path = "" if path == "/" else path
    elif platform == "huggingface.co":
        parts = [p for p in path.split("/") if p]
        depth = 3 if parts and parts[0] in ("spaces", "datasets") else 2
        path = "/" + "/".join(parts[:depth]) if parts else ""
    elif _HOME_PATHS.match(path):
        return host  # home page: query strings never identify a product here
    key = host + path
    if parsed.query and platform in ("play.google.com", "youtube.com"):
        key += "?" + parsed.query  # these hosts name the product in the query (?id= / ?v=)
    return key[:2048]


def site_of(url: str | None) -> str | None:
    """The website a tool lives on, ignoring app./get./try. style subdomains.
    None on shared platforms, where a name match would not mean the same product."""
    normalized = normalize_website_url(url or "")
    if not normalized:
        return None
    host = (urlparse(normalized).hostname or "").lower()
    if _platform(host):
        return None
    labels = host.split(".")
    while len(labels) > 2 and labels[0] in _SAME_SITE_LABELS:
        labels = labels[1:]
    return ".".join(labels)


def name_key(name: str | None) -> str | None:
    """'Zocks AI' -> 'zocks', 'Transcript.LOL' -> 'transcriptlol'. None if too short to trust."""
    text = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower().strip()
    prev = None
    while prev != text:
        prev, text = text, _NAME_TAIL.sub("", text)
    key = re.sub(r"[^a-z0-9]+", "", text)
    return key if len(key) >= 3 else None


def site_name_key(url: str | None, name: str | None) -> str | None:
    """Key for rule 2 (same website + same name), or None when rule 2 does not apply."""
    site, nk = site_of(url), name_key(name)
    return f"{site}|{nk}" if site and nk else None


def find_duplicate_tool(session: Session, url: str, name: str | None, *, exclude_id=None) -> Tool | None:
    """An existing tool (any status, removed included) that is the same product, or None."""
    key = dedupe_key(url)
    canonical = normalize_website_url(url) or url
    query = session.query(Tool).filter(or_(Tool.dedupe_key == key, Tool.website_url_normalized == canonical))
    if exclude_id is not None:
        query = query.filter(Tool.id != exclude_id)
    hit = query.first()
    if hit is not None:
        return hit
    wanted = site_name_key(url, name)
    if wanted is None:
        return None
    site = wanted.split("|", 1)[0]
    nearby = session.query(Tool).filter(
        or_(Tool.dedupe_key == site, Tool.dedupe_key.like(f"{site}/%"),
            Tool.dedupe_key.like(f"%.{site}"), Tool.dedupe_key.like(f"%.{site}/%"))
    )
    if exclude_id is not None:
        nearby = nearby.filter(Tool.id != exclude_id)
    for tool in nearby:
        if site_name_key(tool.website_url_normalized, tool.name) == wanted:
            return tool
    return None
