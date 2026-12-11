"""A temporary failure (robots.txt unreadable, timeout, server error) is never stored as a verdict."""

import asyncio

import httpx
import pytest

from app.services import fetcher, trust


def _client(handler):
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.fixture(autouse=True)
def _no_network_guards(monkeypatch):
    monkeypatch.setattr(fetcher, "is_public_host", lambda host: True)

    async def no_wait(host):
        return None

    monkeypatch.setattr(fetcher, "_throttle", no_wait)
    fetcher._robots_cache.clear()
    yield
    fetcher._robots_cache.clear()


def _robots(handler, url="https://tool.example/"):
    async def run():
        async with _client(handler) as c:
            return await fetcher.robots_allows(c, url)
    return asyncio.run(run())


def test_robots_unreachable_is_unknown_not_no():
    def boom(request):
        raise httpx.ConnectTimeout("slow")
    assert _robots(boom) is None


def test_robots_server_error_is_unknown_not_no():
    assert _robots(lambda r: httpx.Response(503)) is None


def test_robots_rules_still_respected():
    body = "User-agent: *\nDisallow: /\n"
    assert _robots(lambda r: httpx.Response(200, text=body)) is False
    fetcher._robots_cache.clear()
    assert _robots(lambda r: httpx.Response(404)) is True


def test_only_definite_results_are_cached():
    assert fetcher._definite(None, 200)
    assert fetcher._definite(None, 404)
    assert fetcher._definite("robots_disallowed", None)
    assert not fetcher._definite("robots_unavailable", None)
    assert not fetcher._definite("timeout", None)
    assert not fetcher._definite(None, 503)


def test_check_url_raises_on_temporary_failure_unless_final(monkeypatch):
    async def page(url, **kw):
        return fetcher.FetchResult(url=url, error="robots_unavailable")

    async def not_flagged(url):
        return None

    async def age(domain):
        return 4000

    monkeypatch.setattr(trust, "fetch_page", page)
    monkeypatch.setattr(trust, "_safe_browsing_flagged", not_flagged)
    monkeypatch.setattr(trust, "_domain_age_days", age)
    with pytest.raises(trust.TemporaryCheckError):
        asyncio.run(trust.check_url("https://tool.example/", final=False))
    result = asyncio.run(trust.check_url("https://tool.example/", final=True))
    assert result.status in {"manual", "grey", "pass", "fail"}


def test_redirect_target_meta_refresh_and_script():
    base = "https://owner.github.io/proj/"
    assert fetcher.redirect_target('<meta http-equiv="refresh" content="0; url=latest/">', base) == base + "latest/"
    assert fetcher.redirect_target("<meta content='0;URL=https://x.dev/ko/' http-equiv='refresh'>", base) == "https://x.dev/ko/"
    assert fetcher.redirect_target('<script>window.location.href = "/en/"</script>', base) == "https://owner.github.io/en/"
    assert fetcher.redirect_target("<p>Hello</p>", base) is None


def test_fetch_page_follows_redirecting_page(monkeypatch):
    pages = {
        "https://owner.github.io/proj/": '<html><head><meta http-equiv="refresh" content="0; url=latest/"></head></html>',
        "https://owner.github.io/proj/latest/": "<html><head><title>Proj</title></head><body>" + "Real docs. " * 40 + "</body></html>",
    }

    def handler(request):
        if request.url.path == "/robots.txt":
            return httpx.Response(404)
        return httpx.Response(200, text=pages[str(request.url)], headers={"content-type": "text/html"})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(fetcher.httpx, "AsyncClient",
                        lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw))

    class NoCache:
        def __init__(self, *a, **k): pass
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def get(self, *a): return None

    monkeypatch.setattr(fetcher, "Session", NoCache)
    monkeypatch.setattr(fetcher, "_store", lambda session, key, result: None)
    page = asyncio.run(fetcher.fetch_page("https://owner.github.io/proj/", use_cache=False))
    assert page.ok and page.final_url == "https://owner.github.io/proj/latest/"
    assert "Real docs" in page.text
