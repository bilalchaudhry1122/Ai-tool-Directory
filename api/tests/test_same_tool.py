from datetime import datetime, timezone

from app.services.same_tool import dedupe_key, name_key, site_name_key, site_of
from app.sources.directory import newest_first, parse_lastmod
from app.sources.url_normalize import normalize_website_url


def test_home_page_variants_share_one_identity():
    same = [
        "https://zocks.io",
        "http://www.zocks.io/",
        "https://zocks.io/en",
        "https://zocks.io/en-us/",
        "https://zocks.io/home",
        "https://zocks.io/index.html",
        "https://zocks.io/?via=aikendra",
        "https://zocks.io/?utm_source=futurepedia&utm_medium=marketplace",
        "https://ZOCKS.io/#pricing",
    ]
    assert {dedupe_key(u) for u in same} == {"zocks.io"}


def test_different_products_on_one_site_stay_apart():
    assert dedupe_key("https://openai.com/sora") != dedupe_key("https://openai.com")
    assert dedupe_key("https://notion.so/ai") != dedupe_key("https://notion.so")  # /ai is not a language
    assert dedupe_key("https://aws.amazon.com/q/developer") == "aws.amazon.com/q/developer"


def test_code_hosts_use_owner_and_repo():
    assert dedupe_key("https://github.com/Owner/Repo/tree/main/docs") == "github.com/owner/repo"
    assert dedupe_key("https://github.com/owner/repo") != dedupe_key("https://github.com/other/repo")
    assert dedupe_key("https://huggingface.co/spaces/owner/demo/blob/x") == "huggingface.co/spaces/owner/demo"


def test_affiliate_tags_are_dropped_from_the_link_key():
    assert normalize_website_url("https://tool.com/app?via=x&fpr=y&aff=z&id=5") == "https://tool.com/app?id=5"


def test_name_key_ignores_spacing_and_ai_suffix():
    assert name_key("Zocks AI") == name_key("zocks") == "zocks"
    assert name_key("Deepshot.ai") == name_key("Deepshot AI") == "deepshot"
    assert name_key("Transcript.LOL") == name_key("TranscriptLOL")
    assert name_key("Kai") == "kai"  # no separator, so "ai" is part of the name
    assert name_key("AI") is None  # too short to trust


def test_same_site_same_name_matches_across_subdomains_and_paths():
    assert site_of("https://app.hiclip.ai/login") == "hiclip.ai"
    assert site_name_key("https://app.hiclip.ai", "HiClip") == site_name_key("https://hiclip.ai/en", "HiClip AI")
    assert site_name_key("https://adobe.com/firefly", "Firefly") != site_name_key("https://adobe.com/express", "Express")


def test_shared_platforms_never_match_by_name():
    assert site_of("https://github.com/a/agent-skills") is None
    assert site_name_key("https://github.com/a/agent-skills", "Agent Skills") is None


def test_lastmod_parsing_and_newest_first():
    assert parse_lastmod("2026-12-07") == datetime(2026, 12, 7, tzinfo=timezone.utc)
    assert parse_lastmod("2026-12-07T12:02:01.142Z").hour == 12
    assert parse_lastmod("not a date") is None
    pages = [("a", "2026-01-15"), ("b", None), ("c", "2026-12-07T11:00:00Z"), ("d", "2026-12-06")]
    assert [u for u, _ in newest_first(pages)] == ["c", "d", "a", "b"]
