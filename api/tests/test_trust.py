from app.services.fetcher import FetchResult, extract_page, is_public_host
from app.services.trust import (
    Signal,
    combine,
    decide_status,
    github_repo_from_url,
    is_platform_host,
    registrable_domain,
    score_content,
    score_github,
)


def test_registrable_domain():
    assert registrable_domain("app.example.com") == "example.com"
    assert registrable_domain("foo.example.co.uk") == "example.co.uk"
    assert registrable_domain("example.com") == "example.com"


def test_platform_and_github():
    assert is_platform_host("my.vercel.app")
    assert not is_platform_host("example.com")
    assert github_repo_from_url("https://github.com/a/b.git") == ("a", "b")
    assert github_repo_from_url("https://github.com/a") is None
    assert github_repo_from_url("https://example.com/a/b") is None


def test_combine_ignores_unavailable():
    signals = [Signal("a", 10, 1.0), Signal("b", 30, None), Signal("c", 10, 0.0)]
    assert combine(signals) == 50.0
    assert combine([Signal("a", 10, None)]) is None


def test_decide_status():
    assert decide_status(90, flagged=True, robots_allowed=True) == "fail"
    assert decide_status(90, flagged=False, robots_allowed=False) == "manual"
    assert decide_status(None, flagged=False, robots_allowed=True) == "manual"
    assert decide_status(80, flagged=False, robots_allowed=True) == "pass"
    assert decide_status(50, flagged=False, robots_allowed=True) == "grey"
    assert decide_status(10, flagged=False, robots_allowed=True) == "fail"


def test_extract_page_and_content_score():
    html = (
        "<html><head><title>Tool</title><meta name='description' content='hi'></head>"
        "<body><script>x=1</script><a href='/privacy'>Privacy</a>"
        "<a href='/pricing'>Pricing</a><p>" + "word " * 100 + "</p></body></html>"
    )
    text, meta = extract_page(html)
    assert "x=1" not in text
    assert meta["title"] == "Tool" and meta["links"]["privacy"] and not meta["links"]["terms"]
    score, _ = score_content(FetchResult(url="u", status_code=200, text=text, meta=meta))
    assert 0.5 < score < 1.0
    assert score_content(FetchResult(url="u", error="timeout"))[0] == 0.0


def test_score_github_range():
    assert score_github(1000, 800, 5) == 1.0
    assert score_github(0, 5, 900) < 0.3


def test_ssrf_guard_blocks_private():
    assert not is_public_host("localhost")
    assert not is_public_host("127.0.0.1")
    assert not is_public_host("169.254.169.254")


def test_repo_meta_keeps_public_facts_only():
    from app.services.trust import repo_meta

    meta = repo_meta({
        "full_name": "acme/agent", "owner": {"login": "acme", "avatar_url": "https://avatars.githubusercontent.com/u/1?v=4"},
        "stargazers_count": 1234, "forks_count": 56, "language": "Python",
        "license": {"spdx_id": "MIT"}, "topics": ["llm", "agents"], "archived": False,
        "created_at": "2025-01-01T00:00:00Z", "pushed_at": "2026-12-01T00:00:00Z",
    })
    assert meta["stars"] == 1234 and meta["license"] == "MIT" and meta["owner"] == "acme"
    assert repo_meta({"license": {"spdx_id": "NOASSERTION"}, "owner": {"avatar_url": "http://x"}})["license"] is None
    assert repo_meta({"owner": {"avatar_url": "http://x"}})["avatar_url"] is None  # https only


def test_extract_page_drops_nul_bytes():
    text, meta = extract_page("<title>A\x00B</title><p>hello\x00world</p>")
    assert "\x00" not in text and "\x00" not in meta["title"]
    assert "helloworld" in text


def test_extract_page_drops_unclosed_style_at_cutoff():
    text, _ = extract_page("<p>Real words here</p><style>.a{color:red}.b{margin:0")
    assert text == "Real words here"
