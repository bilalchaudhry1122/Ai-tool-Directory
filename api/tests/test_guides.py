from app.services.guides import decide_guide, topic_filter

TOOLS = {
    "pixelmint": "slug: pixelmint\nname: PixelMint\nwhat it is: turns text prompts into pictures",
    "sketchly": "slug: sketchly\nname: Sketchly\nwhat it is: draws rough sketches into finished art",
    "logoforge": "slug: logoforge\nname: LogoForge\nwhat it is: makes logos for small businesses",
    "framewise": "slug: framewise\nname: FrameWise\nwhat it is: edits photos with plain-language requests",
}


def draft(**over):
    d = {
        "on_topic": True,
        "confidence": 0.9,
        "title": "Choosing an AI image generator for everyday work",
        "summary": "How four listed image tools differ.",
        "intro": "A short look at the image makers in our directory and who each one suits.",
        "points": [
            {"heading": "Pictures from a prompt", "body": "Type an idea and PixelMint returns a picture you can refine.", "tools": ["pixelmint"]},
            {"heading": "From sketch to art", "body": "Sketchly is aimed at people who already draw by hand.", "tools": ["sketchly"]},
            {"heading": "Logos for small firms", "body": "LogoForge focuses on brand marks for small companies.", "tools": ["logoforge", "made-up-tool"]},
        ],
        "takeaway": "Start from the job you need done, then compare prices.",
        "faq": [{"question": "Are these free?", "answer": "Some have free plans."}],
    }
    d.update(over)
    return d


def test_topic_filter_free_and_plural():
    assert topic_filter("Free AI image generators") == (["image", "generator"], True)
    assert topic_filter("Best AI coding assistants") == (["coding", "assistant"], False)


def test_guide_publishes_and_drops_invented_tools():
    outcome, reasons, clean, _ = decide_guide(draft(), topic="AI image generators", tool_texts=TOOLS,
                                              recent_titles=[], auto_publish=True)
    assert outcome == "publish", reasons
    assert clean["points"][2]["tools"] == ["logoforge"]
    assert clean["tools_to_try"] == ["pixelmint", "sketchly", "logoforge"]


def test_guide_rejected_with_too_few_listed_tools():
    pts = draft()["points"]
    for p in pts:
        p["tools"] = ["pixelmint"]
    outcome, reasons, _, _ = decide_guide(draft(points=pts), topic="x", tool_texts=TOOLS,
                                          recent_titles=[], auto_publish=True)
    assert outcome == "reject" and "Fewer than 3 of our listed tools" in reasons[0]


def test_guide_rejected_when_title_repeats_recent_guide():
    outcome, reasons, _, _ = decide_guide(draft(), topic="x", tool_texts=TOOLS,
                                          recent_titles=["Choosing an AI image generator for everyday work"],
                                          auto_publish=True)
    assert outcome == "reject" and "recent guide" in reasons[0]


def test_guide_with_web_address_waits_for_review():
    pts = draft()["points"]
    pts[0]["body"] += " See www.pixelmint.example for plans."
    outcome, reasons, _, _ = decide_guide(draft(points=pts), topic="x", tool_texts=TOOLS,
                                          recent_titles=[], auto_publish=True)
    assert outcome == "review" and any("web address" in r for r in reasons)


def test_tool_brief_handles_feature_objects_and_strings():
    from types import SimpleNamespace

    from app.services.guides import tool_brief

    t = SimpleNamespace(slug="x", name="X", price_type="free", tagline="does x", description="long text",
                        details={"key_features": [{"title": "Fast", "detail": "quick results"}, "Plain"],
                                 "audience": ["Writers"], "pricing_summary": "Free plan"})
    brief = tool_brief(t)
    assert "Fast: quick results; Plain" in brief and "made for: Writers" in brief
