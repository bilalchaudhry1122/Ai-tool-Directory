"""Duplicate detection: exact URL (ingest) + embedding near-duplicates (pgvector)."""

from __future__ import annotations

import math
import uuid
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.db.models.candidate import Candidate
from app.db.models.tool import Tool

# Cosine similarity >= threshold ⇒ near-duplicate.
# pgvector cosine_distance <=> is (1 - cosine_similarity) for unit vectors.
DEFAULT_SIMILARITY_THRESHOLD = 0.92


@dataclass(frozen=True)
class SimilarMatch:
    table: str
    id: uuid.UUID
    website_url_normalized: str
    name: str
    similarity: float


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = 0.0
    na = 0.0
    nb = 0.0
    for x, y in zip(a, b, strict=True):
        dot += x * y
        na += x * x
        nb += y * y
    if na <= 0.0 or nb <= 0.0:
        return 0.0
    return dot / (math.sqrt(na) * math.sqrt(nb))


def find_similar_by_embedding(
    session: Session,
    embedding: list[float],
    *,
    threshold: float = DEFAULT_SIMILARITY_THRESHOLD,
    limit: int = 5,
    exclude_candidate_id: uuid.UUID | None = None,
) -> list[SimilarMatch]:
    """Return candidates/tools whose embedding cosine similarity >= threshold."""
    if not embedding:
        return []

    max_distance = 1.0 - threshold
    matches: list[SimilarMatch] = []

    cand_dist = Candidate.embedding.cosine_distance(embedding)
    cand_q = (
        session.query(
            Candidate.id,
            Candidate.website_url_normalized,
            Candidate.name,
            cand_dist.label("distance"),
        )
        .filter(Candidate.embedding.isnot(None))
        .filter(cand_dist <= max_distance)
        .order_by(cand_dist)
        .limit(limit)
    )
    if exclude_candidate_id is not None:
        cand_q = cand_q.filter(Candidate.id != exclude_candidate_id)

    for row in cand_q.all():
        distance = float(row.distance)
        matches.append(
            SimilarMatch(
                table="candidates",
                id=row.id,
                website_url_normalized=row.website_url_normalized,
                name=row.name,
                similarity=1.0 - distance,
            )
        )

    tool_dist = Tool.embedding.cosine_distance(embedding)
    tool_q = (
        session.query(
            Tool.id,
            Tool.website_url_normalized,
            Tool.name,
            tool_dist.label("distance"),
        )
        .filter(Tool.embedding.isnot(None))
        .filter(tool_dist <= max_distance)
        .order_by(tool_dist)
        .limit(limit)
    )
    for row in tool_q.all():
        distance = float(row.distance)
        matches.append(
            SimilarMatch(
                table="tools",
                id=row.id,
                website_url_normalized=row.website_url_normalized,
                name=row.name,
                similarity=1.0 - distance,
            )
        )

    matches.sort(key=lambda m: m.similarity, reverse=True)
    return matches[:limit]


def is_near_duplicate_in_batch(
    embedding: list[float],
    prior_embeddings: list[list[float]],
    *,
    threshold: float = DEFAULT_SIMILARITY_THRESHOLD,
) -> bool:
    """True if embedding is near-duplicate of any vector already accepted in this batch."""
    for other in prior_embeddings:
        if cosine_similarity(embedding, other) >= threshold:
            return True
    return False
