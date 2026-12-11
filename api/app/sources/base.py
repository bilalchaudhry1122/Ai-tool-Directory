"""Shared candidate shape every source must produce."""

from datetime import datetime

from pydantic import BaseModel, HttpUrl


class CandidateIn(BaseModel):
    """Normalized find from any source before duplicate detection / pipeline."""

    name: str
    website_url: HttpUrl | str
    raw_text: str = ""
    source_key: str
    found_at: datetime
    # When the source listed it (directory sitemap date); defaults to found_at.
    listed_at: datetime | None = None
