from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.services.blog import build_prompt, decide_post, slugify
from app.services.news import NewsItem, keyword_terms, matches, parse_feed, select

NOW = datetime.now(timezone.utc)

RSS = f"""<?xml version="1.0"?><rss version="2.0"
 xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
<item><title>New AI video model &amp; editor</title><link>https://news.example.com/a?utm_source=rss</link>
<pubDate>{NOW.strftime('%a, %d %b %Y %H:%M:%S GMT')}</pubDate><description>Short</description>
<content:encoded><![CDATA[<p>A much longer body about video.</p>]]></content:encoded></item>
<item><title>No date</title><link>https://news.example.com/b</link></item>
</channel></rss>"""

ATOM = f"""<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
<entry><title>Coding agents get faster</title><link rel="alternate" href="https://blog.example.org/x"/>
<published>{NOW.isoformat()}</published><summary>Agents that write code.</summary></entry></feed>"""


def test_parse_rss_and_atom():
    items = parse_feed(RSS)
    assert len(items) == 1  # the item without a date is skipped
    assert items[0].title == "New AI video model & editor"
    assert items[0].url == "https://news.example.com/a"  # tracking tag removed
    assert "longer body" in items[0].summary
    atom = parse_feed(ATOM)
    assert atom[0].url == "https://blog.example.org/x" and atom[0].site == "blog.example.org"
    assert parse_feed("not xml") == []


def test_keyword_matching():
    assert keyword_terms("AI coding agents") == ["coding", "agents"]
    assert matches("AI coding agents", "A new coding agent for teams")  # agent ~ agents
    assert not matches("AI coding agents", "Coding bootcamps are booming")
    assert matches("AI video", "Video generation gets cheaper")
    assert not matches("AI video", "Videogames, as a word, is not the topic")


def _item(n, site="a.com", days=0, title="AI video news"):
    return NewsItem(title=f"{title} {n}", url=f"https://{site}/{n}", site=site,
                    published_at=NOW - timedelta(days=days), summary="")


def test_select_fresh_unique_two_per_site():
    items = [_item(1), _item(2), _item(3), _item(4, "b.com"), _item(5, "c.com", days=30),
             _item(6, "d.com", title="Unrelated headline")]
    picked = select(items, "AI video", since=NOW - timedelta(days=7), exclude_urls={"https://b.com/4"},
                    limit=10)
    urls = [i.url for i in picked]
    assert urls.count("https://a.com/1") == 1 and len([u for u in urls if "a.com" in u]) == 2
    assert "https://b.com/4" not in urls  # used in a recent post
    assert "https://c.com/5" not in urls  # too old
    assert "https://d.com/6" not in urls  # not about the keyword


# Realistic length: 60 distinct words per source.
SOURCES = {n: " ".join(f"word{n}x{i}" for i in range(60)) for n in (1, 2, 3)}


def _draft(**over):
    d = {
        "on_topic": True, "confidence": 0.9,
        "title": "AI video tools get faster this week",
        "summary": "Video generation news.", "intro": "This week in AI video.",
        "points": [{"heading": "A", "body": "Our own words about a launch.", "sources": [1]},
                   {"heading": "B", "body": "Our own words about pricing.", "sources": [2]},
                   {"heading": "C", "body": "Our own words about safety.", "sources": [3, 9]}],
        "takeaway": "Worth a look.", "tools_to_try": ["real-tool", "made-up-tool"],
        "faq": [{"question": "Q?", "answer": "A."}],
    }
    d.update(over)
    return d


def _decide(draft, **kw):
    args = dict(keyword="AI video", source_texts=SOURCES, offered_slugs=["real-tool"],
                recent_titles=[], auto_publish=True) | kw
    return decide_post(draft, **args)


def test_clear_post_publishes_and_is_cleaned():
    outcome, reasons, clean, copied = _decide(_draft())
    assert outcome == "publish", reasons
    assert clean["points"][2]["sources"] == [3]  # source 9 does not exist: dropped
    assert clean["tools_to_try"] == ["real-tool"]  # only tools we actually list
    assert copied == 0.0


def test_auto_publish_off_waits_for_review():
    assert _decide(_draft(), auto_publish=False)[0] == "review"


def test_points_without_real_sources_are_rejected():
    pts = [{"heading": "A", "body": "x", "sources": [7]}, {"heading": "B", "body": "y", "sources": []}]
    outcome, reasons, *_ = _decide(_draft(points=pts))
    assert outcome == "reject" and "traced to a source" in reasons[0]


def test_copied_wording_is_rejected():
    pts = [{"heading": "A", "body": SOURCES[1], "sources": [1]},
           {"heading": "B", "body": SOURCES[2], "sources": [2]},
           {"heading": "C", "body": SOURCES[3], "sources": [3]}]
    outcome, reasons, _, copied = _decide(_draft(points=pts))
    assert outcome == "reject" and copied > 0.35


def test_web_address_in_text_goes_to_review():
    outcome, reasons, *_ = _decide(_draft(intro="See https://example.com for AI video news."))
    assert outcome == "review" and any("web address" in r for r in reasons)


def test_repeat_of_recent_post_is_rejected():
    outcome, reasons, *_ = _decide(_draft(), recent_titles=["AI video tools get faster this week!"])
    assert outcome == "reject" and "recent post" in reasons[0]


def test_off_topic_is_rejected():
    assert _decide(_draft(on_topic=False))[0] == "reject"


def test_slugify_and_prompt():
    assert slugify("What's new in AI video? (Dec 2026)") == "what-s-new-in-ai-video-dec-2026"
    prompt = build_prompt("AI video", [(_item(1), "body text")], [{"slug": "s", "name": "N", "tagline": "t"}],
                          "2026-12-08")
    assert "SOURCE 1" in prompt and "s: N - t" in prompt


@pytest.mark.parametrize("method,path", [
    ("get", "/admin/blog/keywords"), ("post", "/admin/blog/keywords"), ("get", "/admin/blog/posts"),
    ("post", "/admin/blog/write"), ("post", "/admin/blog/posts/x/publish"),
])
def test_admin_blog_requires_login(method, path, monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "test-secret-test-secret-test-secret")
    from app.core.config import get_settings
    get_settings.cache_clear()
    from app.main import app

    client = TestClient(app)
    assert getattr(client, method)(path).status_code == 401
    get_settings.cache_clear()
