from app.services.publishing import slugify


def test_slugify():
    assert slugify("Cool AI Tool!") == "cool-ai-tool"
    assert slugify("  Ünïcode  Tool ") == "unicode-tool"
    assert slugify("!!!") == "tool"
