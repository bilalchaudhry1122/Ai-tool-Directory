"""Blog editor checks: what the admin may save, and what a post needs before it goes live."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.blog_editor import EditError, PostEdit, changed_fields, clean_edit


def _edit(**over) -> PostEdit:
    data = {
        "title": "  Best AI voice tools  ", "summary": "Short summary", "slug": "best-ai-voice-tools",
        "seo_title": "", "meta_description": " A description ", "focus_keyword": "ai voice",
        "content": {"intro": "Intro", "points": [
            {"heading": "One", "body": "Text one", "sources": [1, 9, 1], "tools": ["a", "zzz"]},
            {"heading": "", "body": ""},  # left blank in the editor: dropped
        ], "takeaway": "Take", "faq": [{"question": "Q?", "answer": "A."}, {"question": "", "answer": "x"}]},
    } | over
    return PostEdit.model_validate(data)


def test_news_keeps_only_own_sources_and_cleans_text():
    out = clean_edit(_edit(), kind="news", source_numbers={1, 2}, tool_slugs=["a"], publishing=False)
    assert out["title"] == "Best AI voice tools"
    assert out["seo_title"] is None  # empty = use the title
    assert out["meta_description"] == "A description"
    assert out["content"]["points"] == [{"heading": "One", "body": "Text one", "sources": [1]}]
    assert out["content"]["faq"] == [{"question": "Q?", "answer": "A."}]


def test_guide_keeps_only_own_tools():
    out = clean_edit(_edit(), kind="guide", source_numbers=set(), tool_slugs=["a", "b"], publishing=False)
    assert out["content"]["points"][0] == {"heading": "One", "body": "Text one", "tools": ["a"]}


@pytest.mark.parametrize("slug", ["Best AI", "best--ai", "-best", "best_ai", "bést-ai", ""])
def test_bad_web_address_is_refused(slug):
    with pytest.raises(EditError):
        clean_edit(_edit(slug=slug), kind="news", source_numbers=set(), tool_slugs=[], publishing=False)


def test_uppercase_address_is_lowered():
    out = clean_edit(_edit(slug="Best-AI-Voice"), kind="news", source_numbers=set(), tool_slugs=[],
                     publishing=False)
    assert out["slug"] == "best-ai-voice"


def test_publishing_needs_title_text_and_headings():
    with pytest.raises(EditError, match="title"):
        clean_edit(_edit(title="  "), kind="news", source_numbers=set(), tool_slugs=[], publishing=False)
    empty = _edit(content={"intro": "x", "points": [], "takeaway": "", "faq": []})
    clean_edit(empty, kind="news", source_numbers=set(), tool_slugs=[], publishing=False)  # a draft may be empty
    with pytest.raises(EditError, match="at least one section"):
        clean_edit(empty, kind="news", source_numbers=set(), tool_slugs=[], publishing=True)
    no_heading = _edit(content={"intro": "", "points": [{"heading": "", "body": "Text"}], "takeaway": "", "faq": []})
    with pytest.raises(EditError, match="heading"):
        clean_edit(no_heading, kind="news", source_numbers=set(), tool_slugs=[], publishing=True)


def test_changed_fields():
    assert changed_fields({"title": "A", "slug": "a"}, {"title": "A", "slug": "b"}) == ["slug"]


def test_editor_routes_need_admin_login():
    c = TestClient(app)
    some_id = "00000000-0000-0000-0000-000000000000"
    assert c.put(f"/admin/blog/posts/{some_id}", json={}).status_code == 401
    assert c.post(f"/admin/blog/posts/{some_id}/restore").status_code == 401
    assert c.get(f"/admin/blog/posts/{some_id}/preview").status_code == 401


# ---- WordPress / Yoast extras -----------------------------------------------------------

def test_tags_and_related_keywords_are_cleaned():
    out = clean_edit(_edit(tags=["  Voice  Cloning ", "voice cloning", "", "TTS"],
                           related_keywords=["AI voice", "text to speech", " Text  to speech "]),
                     kind="news", source_numbers=set(), tool_slugs=[], publishing=False)
    assert out["tags"] == ["voice cloning", "tts"]  # one space, lower case, no repeats
    # the focus keyword itself is not repeated as a related keyword
    assert out["related_keywords"] == ["text to speech"]


def test_advanced_seo_fields():
    out = clean_edit(_edit(canonical_url=" https://example.com/original ", schema_type="BlogPosting",
                           noindex=True, breadcrumb_title="  Voice  tools ", og_title=" ", author_name=" Sam  Lee "),
                     kind="news", source_numbers=set(), tool_slugs=[], publishing=False)
    assert out["canonical_url"] == "https://example.com/original"
    assert out["schema_type"] == "BlogPosting" and out["noindex"] is True
    assert out["breadcrumb_title"] == "Voice tools"
    assert out["og_title"] is None  # empty = the SEO title is used
    assert out["author_name"] == "Sam Lee"
    defaults = clean_edit(_edit(), kind="news", source_numbers=set(), tool_slugs=[], publishing=False)
    assert defaults["schema_type"] is None and defaults["canonical_url"] is None and defaults["tags"] == []


@pytest.mark.parametrize("url", ["example.com", "javascript:alert(1)", "ftp://x.com/a", "https://"])
def test_bad_canonical_url_is_refused(url):
    with pytest.raises(EditError, match="canonical"):
        clean_edit(_edit(canonical_url=url), kind="news", source_numbers=set(), tool_slugs=[], publishing=False)


def test_bad_picture_id_is_refused():
    with pytest.raises(EditError, match="featured image"):
        clean_edit(_edit(featured_image_id="not-an-id"), kind="news", source_numbers=set(), tool_slugs=[],
                   publishing=False)


def test_dates_without_time_zone_are_utc():
    from datetime import datetime, timezone

    from app.services.blog_editor import as_utc

    assert as_utc(datetime(2026, 12, 24, 9, 0)) == datetime(2026, 12, 24, 9, 0, tzinfo=timezone.utc)


def test_new_editor_routes_need_admin_login():
    c = TestClient(app)
    some_id = "00000000-0000-0000-0000-000000000000"
    assert c.get(f"/admin/blog/posts/{some_id}/revisions").status_code == 401
    assert c.get(f"/admin/blog/revisions/{some_id}").status_code == 401
    assert c.get("/admin/blog/media").status_code == 401
    assert c.post("/admin/blog/media", content=b"x", headers={"Content-Type": "image/png"}).status_code == 401
    assert c.delete(f"/admin/blog/media/{some_id}").status_code == 401
    assert c.get("/admin/blog/keyphrases").status_code == 401
