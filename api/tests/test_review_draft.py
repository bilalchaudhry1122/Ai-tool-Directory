from app.services.review_draft import clean_draft, clean_post_text, enough_facts, facts_for


def test_post_text_that_only_names_the_directory_is_dropped():
    assert clean_post_text("Listed on AI Kendra: https://aikendra.com/ai-tools/tool/placeme") == ""
    hn = "Show HN: GitDB – Git for agents\n\nHi HN,<p>I&#x27;m launching <a href=\"https://x.y\">GitDB</a> today.</p>"
    assert clean_post_text(hn) == "Show HN: GitDB – Git for agents Hi HN, I'm launching GitDB today."


def test_enough_facts_needs_a_real_description():
    assert not enough_facts("Rose", "", "")
    assert enough_facts("PlaceMe - AI Photo & Product Studio", "Transform any portrait or product photo into editorial scenes.", "")
    assert enough_facts("AI Summaries Tailored to You for YouTube", "", "")  # a descriptive title alone


def test_facts_leave_out_empty_parts_and_repeated_title():
    f = facts_for("PlaceMe", "https://tryplaceme.app/", "PlaceMe - AI Photo", "Edit photos.", "PlaceMe - AI Photo", "")
    assert "Page title: PlaceMe - AI Photo" in f and "Visible page text" not in f and "Post where" not in f


def test_clean_draft_keeps_closed_lists():
    d = clean_draft({"name": " Place  Me ", "category": "photos", "price_type": "cheap", "tags": ["AI", "ai", " Photo "],
                     "description": "x" * 3000, "confidence": "0.456", "is_ai_tool": True, "tagline": "t"})
    assert d["name"] == "Place Me" and d["category"] == "other" and d["price_type"] == "unknown"
    assert d["tags"] == ["ai", "photo"] and len(d["description"]) == 2000 and d["confidence"] == 0.46
