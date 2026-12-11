from app.sources.directory import extract_tool, is_item_url, parse_sitemap

SITEMAP = """<?xml version="1.0"?><urlset>
<url><loc>https://www.futurepedia.io/tool/datavolo</loc><lastmod>2026-12-07T10:31:59Z</lastmod></url>
<url><loc>https://www.futurepedia.io/tool/ollama</loc></url>
<url><loc>https://www.futurepedia.io/ai-tools</loc></url>
</urlset>"""

INDEX = """<sitemapindex><sitemap><loc>https://aikendra.com/sitemap.xml</loc></sitemap></sitemapindex>"""


def test_parse_sitemap_pages_and_index():
    pages, children = parse_sitemap(SITEMAP)
    assert pages[0] == ("https://www.futurepedia.io/tool/datavolo", "2026-12-07T10:31:59Z")
    assert pages[1][1] is None and len(pages) == 3 and children == []
    assert parse_sitemap(INDEX) == ([], ["https://aikendra.com/sitemap.xml"])


def test_is_item_url_one_segment_only():
    inc = ["/ai-tools/tool/", "/open-source/"]
    assert is_item_url("https://aikendra.com/ai-tools/tool/uyo", inc)
    assert is_item_url("https://aikendra.com/open-source/langchain", inc)
    assert not is_item_url("https://aikendra.com/open-source/", inc)
    assert not is_item_url("https://aikendra.com/open-source/page/2", inc)
    assert not is_item_url("https://aikendra.com/ai-tools/image-generation", inc)


def test_extract_prefers_visit_link_and_skips_own_and_social():
    html = (
        '<a href="/ai-tools">Back</a><h1>Datavolo</h1>'
        '<a href="https://www.linkedin.com/company/datavolo">in</a>'
        '<a href="https://www.futurepedia.io/tool/other">Other</a>'
        '<a href="https://partner.example/ad">Sponsored</a>'
        '<a href="https://www.datavolo.io?utm_source=futurepedia" rel="noopener">Visit Website</a>'
    )
    name, link = extract_tool(html, "https://www.futurepedia.io/tool/datavolo")
    assert name == "Datavolo"
    assert link == "https://www.datavolo.io?utm_source=futurepedia"


def test_extract_falls_back_to_first_external_and_og_title():
    html = (
        '<meta property="og:title" content="Uyo | AI Kendra">'
        '<a href="https://www.instagram.com/aikendra_official">ig</a>'
        '<a href="https://uyo.io/">uyo.io ↗</a>'
    )
    assert extract_tool(html, "https://aikendra.com/ai-tools/tool/uyo") == ("Uyo", "https://uyo.io/")


def test_extract_no_link():
    assert extract_tool("<h1>Thing</h1><a href='/x'>x</a>", "https://aikendra.com/a/b")[1] is None


def test_strip_tracking_keeps_real_params():
    from app.sources.url_normalize import strip_tracking

    assert strip_tracking("https://www.trae.ai/home?utm_source=futurepedia&utm_medium=m") == "https://www.trae.ai/home"
    assert strip_tracking("https://x.io/?ref=fp&lang=en#top") == "https://x.io/?lang=en"
