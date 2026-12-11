"""Shared DB string constants / allowed values."""

TOOL_STATUSES = (
    "candidate",
    "needs_review",
    "published",
    "rejected",
    "removed",
)

TRUST_LEVELS = ("low", "medium", "high")

SOURCE_RUN_STATUSES = ("running", "success", "error")

PIPELINE_STEP_STATUSES = ("pending", "success", "error", "skipped")

# Gemini gemini-embedding-001 with output_dimensionality=768 (free path).
# OpenRouter openai/text-embedding-3-small can request dimensions=768 when used.
EMBEDDING_DIMENSIONS = 768

# Closed category list — mirrors docs/categories.md (changing it is a deliberate migration).
CATEGORY_SLUGS = (
    "image-generation",
    "coding",
    "writing",
    "video",
    "audio",
    "marketing",
    "finance",
    "productivity",
    "chatbots",
    "other",
)

PRICE_TYPES = ("free", "freemium", "paid", "open-source", "unknown")
