from app.services.blog_seo import (
    DESC_MAX,
    DESC_MIN,
    SITE_SUFFIX,
    TITLE_MAX,
    add_internal_links,
    auto_seo,
    choose_keyphrase,
    count_internal_links,
    count_keyword,
    has_keyword,
    make_meta_description,
    make_seo_title,
    make_slug,
    pick_related,
    pick_tags,
    plain,
    topic_category,
)

INTRO = ("AI video tools moved fast this week. Several releases let people make AI video on their own "
         "computer. However, the bigger news is about cost, because local tools avoid cloud fees.")
CONTENT = {
    "intro": INTRO,
    "points": [
        {"heading": "AI video goes local", "body": "This week Runway added a desktop app for AI video. It renders "
         "clips offline, so creators keep their files private. " * 3, "sources": [1]},
        {"heading": "Editors add sound", "body": "Some editors now add music and voice to clips. "
         "For example, Pika Labs mixes sound into short clips. " * 3, "sources": [2]},
    ],
    "takeaway": "If you make short videos, try a local AI video tool first and compare costs.",
    "faq": [{"question": "Is AI video free?", "answer": "Some tools have free plans with limits."}],
}


def test_keyword_matching_follows_the_editor():
    assert has_keyword("Best AI-video tools", "ai video")
    assert has_keyword("It’s AI video", "AI Video")
    assert not has_keyword("AI videos", "AI video")
    assert count_keyword("ai video and ai video", "AI video") == 2
    assert plain("**Bold** [Runway](/tools/runway) ## Head") == "Bold Runway ## Head"


def test_keyphrase_prefers_one_in_title_and_intro():
    kw = choose_keyphrase(["AI video generation", "AI video"], title="AI video tools go local",
                          content=CONTENT, taken=set())
    assert kw == "AI video"


def test_keyphrase_avoids_one_another_post_uses_when_another_fits():
    content = {**CONTENT, "intro": INTRO + " Local AI video tools are cheaper."}
    title = "Local AI video tools: AI video goes offline"
    assert choose_keyphrase(["local AI video tools", "AI video"], title=title, content=content,
                            taken={"local ai video tools"}) == "AI video"


def test_keyphrase_from_the_ai_is_a_search_phrase_not_a_headline():
    content = {**CONTENT, "intro": "Chatbots face a news lawsuit this week. AI chatbots are busy."}
    kw = choose_keyphrase(["chatbots face a news lawsuit", "AI chatbots"], title="Chatbots face a news lawsuit",
                          content=content, taken=set(), topic="AI chatbots")
    assert kw == "AI chatbots"
    # ...but the admin's own longer choice is kept
    assert choose_keyphrase(["chatbots face a news lawsuit"], title="Chatbots face a news lawsuit",
                            content=content, taken=set(), trusted=("chatbots face a news lawsuit",)) \
        == "chatbots face a news lawsuit"


def test_keyphrase_falls_back_to_the_topics_core_word_when_the_post_never_uses_the_topic():
    content = {"intro": "Three chatbots stories stood out. Chatbots are busy.", "points": [
        {"heading": "Chatbots in court", "body": "A lawsuit names two chatbots. " * 5}], "takeaway": "", "faq": []}
    kw = choose_keyphrase(["AI chatbot", "AI chatbots"], title="Chatbots face a news lawsuit", content=content,
                          taken=set(), topic="AI chatbots")
    assert kw == "chatbots"  # "AI chatbots" is not in the post at all
    # but the full topic wins whenever the post uses it
    used = {**content, "intro": "AI chatbots were busy. " + content["intro"]}
    assert choose_keyphrase(["AI chatbots"], title="AI chatbots face a lawsuit", content=used, taken=set(),
                            topic="AI chatbots") == "AI chatbots"


def test_keyphrase_rejects_single_broad_words_unless_topic():
    assert choose_keyphrase(["AI", "AI video"], title="AI video", content=CONTENT, taken=set()) == "AI video"
    assert choose_keyphrase(["chatbots"], title="Chatbots news", content=CONTENT, taken=set(),
                            topic="chatbots") == "chatbots"


def test_keyphrase_tries_singular_and_plural():
    content = {**CONTENT, "intro": "Pick an AI writing tool that fits your work."}
    kw = choose_keyphrase(["AI writing tools"], title="Choosing an AI Writing Tool", content=content,
                          taken=set())
    assert kw == "AI writing tool"


def test_seo_title_uses_a_fitting_suggestion():
    t = make_seo_title("AI video", suggested="AI video: local tools grow", title="A long headline " * 5)
    assert t == "AI video: local tools grow"
    assert len(t + SITE_SUFFIX) <= 60


def test_seo_title_expands_a_headline_that_starts_with_part_of_the_keyphrase():
    t = make_seo_title("AI coding agents", suggested="",
                       title="Coding agents get new apps, plan sign-ins and calls for tighter controls")
    assert t == "AI coding agents get new apps"


def test_seo_title_keeps_a_whole_headline_rather_than_a_fragment():
    title = "Choosing the Right AI Writing Tool for Your Workflow"
    assert make_seo_title("AI writing tool", suggested="", title=title) == title


def test_seo_title_cuts_only_when_no_whole_title_has_the_keyphrase():
    t = make_seo_title("AI music", suggested="", title="Streaming services draw firmer lines around songs")
    assert t == "AI music: Streaming services draw firmer lines"  # cut between words, at most 49
    t = make_seo_title("AI chatbot", suggested="", title="Chatbots face a news lawsuit, a bank's agent plans")
    assert t == "AI chatbot: Chatbots face a news lawsuit"  # the headline's first part, whole


def test_meta_description_fits_and_contains_keyphrase():
    m = make_meta_description("AI video", suggested="Too short.", summary="Local AI video tools grew.",
                              intro=INTRO)
    assert DESC_MIN <= len(m) <= DESC_MAX or len(m) <= DESC_MAX
    assert has_keyword(m, "AI video")
    long = "AI video " + "word " * 60
    assert len(make_meta_description("AI video", suggested=long, summary="", intro="")) <= DESC_MAX


def test_slug_has_keyphrase_no_filler_and_is_short():
    assert make_slug("AI video", "How the new AI video tools work for you") == "how-new-ai-video-tools-work"
    s = make_slug("AI chatbots", "Chatbots face a news lawsuit, a bank's agent plans and advice to sound less human")
    assert s.startswith("ai-chatbots-") and len(s) <= 56 and "-a-" not in s and "bank-s" not in s


def test_related_and_tags_are_cleaned():
    text = "AI video tools and video editing apps"
    assert pick_related(["video editing", "AI video", "not used phrase", "VIDEO EDITING"], focus="AI video",
                        topic="AI video", text=text) == ["video editing"]
    assert pick_tags(["#Video Editing", "video editing", "the", "Open Source"], fallback="ai video") == [
        "video editing", "open source", "ai video"]
    assert pick_tags([], fallback="AI video") == ["ai video"]
    assert pick_tags(["ai writing tools", "buyer guide"], fallback="AI writing tool") == ["ai writing tools", "buyer guide"]


def test_internal_links_link_first_mention_outside_headings_and_links():
    content = {"intro": "## Runway\nNews on AI video.", "points": [
        {"heading": "Runway", "body": "**Runway** grew. Today Runway shipped an app. Runway again."}],
        "takeaway": "", "faq": []}
    new, linked = add_internal_links(content, tools=[{"slug": "runway", "name": "Runway"}],
                                     category="video", anchors=["AI video"], have=0)
    assert new["points"][0]["body"] == "**Runway** grew. Today [Runway](/tools/runway) shipped an app. Runway again."
    assert new["intro"] == "## Runway\nNews on [AI video](/categories/video)."
    assert content["points"][0]["body"].startswith("**Runway** grew. Today Runway")  # input unchanged
    assert linked == ["the video category page", "Runway"] or linked == ["Runway", "the video category page"]
    assert count_internal_links(new) == 2


def test_internal_links_skip_when_enough_and_ignore_pictures():
    content = {"intro": "![A chart](/media/0f0f0f0f-0000-0000-0000-000000000000)", "points": [],
               "takeaway": "", "faq": []}
    assert count_internal_links(content) == 0
    same, linked = add_internal_links(CONTENT, tools=[{"slug": "runway", "name": "Runway"}],
                                      category="video", anchors=["AI video"], have=3)
    assert same is CONTENT and linked == []


def test_topic_category():
    assert topic_category("AI coding agents") == "coding"
    assert topic_category("AI music") == "audio"
    assert topic_category("Quantum things") is None


def test_auto_seo_end_to_end():
    r = auto_seo(topic="AI video", title="AI video tools go local as editors add sound",
                 summary="Local AI video tools grew this week.", content=CONTENT,
                 suggestions={"focus_keyphrase": "AI video", "seo_title": "AI video goes local",
                              "meta_description": "AI video tools now run on your own computer, and editors "
                                                  "add music and voice to clips. Here is what changed and "
                                                  "what it costs.",
                              "related_keywords": ["video editing", "local AI"], "tags": ["video", "Editing"]},
                 tools=[{"slug": "runway", "name": "Runway"}], tool_count=1, taken={"ai video editors"})
    assert r.focus_keyword == "AI video"
    assert r.seo_title == "AI video goes local"
    assert has_keyword(r.meta_description, "AI video") and len(r.meta_description) <= DESC_MAX
    assert r.slug == "ai-video-tools-go-local-editors-add-sound"
    assert r.tags == ["video", "editing", "ai video"]
    assert "[Runway](/tools/runway)" in r.content["points"][0]["body"]
    assert any(n.startswith("Linked to our own pages") for n in r.notes)


def test_ai_answers_wrapped_in_properties_are_read():
    import pydantic
    import pytest

    from app.services.llm import BlogDraft, SeoSuggestion

    # Some free models echo the schema's shape around their answer.
    wrapped = {"properties": {"focus_keyphrase": "AI chatbots", "seo_title": "AI chatbots in court",
                              "meta_description": "m", "related_keywords": [], "tags": ["law"]}}
    assert SeoSuggestion.model_validate(wrapped).seo_title == "AI chatbots in court"
    with pytest.raises(pydantic.ValidationError):  # an empty answer fails, so the next model is tried
        SeoSuggestion.model_validate({"properties": {}})
    draft = BlogDraft.model_validate({"on_topic": True, "confidence": 0.9, "title": "t", "summary": "s",
                                      "intro": "i", "points": [], "takeaway": "k", "tools_to_try": [], "faq": []})
    assert draft.seo_title == "" and draft.tags == []  # a draft without SEO ideas is still usable
    half = BlogDraft.model_validate({"on_topic": True, "confidence": 0.9, "title": "t", "summary": "s", "intro": "i",
                                     "points": [], "takeaway": "k", "tools_to_try": [],
                                     "faq": [{"question": "Q1?", "answer": "A1"}, {"question": "Q2?"}]})
    assert [q.question for q in half.faq] == ["Q1?"]  # the unanswered question is dropped
