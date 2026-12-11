"""Smoke: Gemini/OpenRouter embeddings + pgvector near-dupe lookup."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.openrouter_client import openrouter_configured
from app.db.models.candidate import Candidate
from app.db.models.constants import EMBEDDING_DIMENSIONS
from app.db.models.source import Source
from app.db.session import get_engine
from app.services.dedupe import cosine_similarity, find_similar_by_embedding
from app.services.embeddings import (
    candidate_embed_text,
    embed_texts,
    embeddings_available,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("scripts.smoke_embeddings")


def main() -> None:
    settings = get_settings()
    print(f"openrouter_configured={openrouter_configured()}")
    print(f"embeddings_available={embeddings_available()}")
    print(f"embedding_dims={EMBEDDING_DIMENSIONS}")
    print(f"preferred={('openrouter' if openrouter_configured() else 'gemini')}")

    if not embeddings_available():
        raise SystemExit("No embeddings provider (set GEMINI_API_KEY or OPENROUTER_API_KEY)")

    text_a = candidate_embed_text(
        name="Acme AI Writer",
        website_url="https://acme-ai-writer.example",
        raw_text="AI writing assistant for blogs and docs",
    )
    text_b = candidate_embed_text(
        name="Acme AI Writer",
        website_url="https://acme-ai-writer.example/home",
        raw_text="AI writing assistant for blogs and documentation",
    )
    text_c = candidate_embed_text(
        name="Farm Tractor Parts",
        website_url="https://tractor-parts.example",
        raw_text="Used tractor parts and heavy equipment",
    )

    vectors = embed_texts([text_a, text_b, text_c])
    if len(vectors) != 3:
        raise SystemExit(f"expected 3 vectors, got {len(vectors)}")
    if any(len(v) != EMBEDDING_DIMENSIONS for v in vectors):
        raise SystemExit(
            f"bad dims: {[len(v) for v in vectors]} want {EMBEDDING_DIMENSIONS}"
        )

    sim_near = cosine_similarity(vectors[0], vectors[1])
    sim_far = cosine_similarity(vectors[0], vectors[2])
    print(f"sim_near={sim_near:.4f} sim_far={sim_far:.4f}")
    if sim_near < 0.85:
        raise SystemExit(f"near texts should be similar, got {sim_near:.4f}")
    if sim_far >= sim_near:
        raise SystemExit(f"far text should be less similar ({sim_far} >= {sim_near})")

    engine = get_engine()
    marker = f"smoke-embed-{uuid.uuid4().hex[:8]}"
    cand_id = uuid.uuid4()

    with Session(engine) as session:
        source = session.query(Source).filter(Source.key == "hackernews").one()
        session.add(
            Candidate(
                id=cand_id,
                source_id=source.id,
                name="Acme AI Writer",
                website_url=f"https://{marker}.example",
                website_url_normalized=f"https://{marker}.example",
                raw_text="AI writing assistant for blogs and docs",
                found_at=datetime.now(timezone.utc),
                status="candidate",
                embedding=vectors[0],
            )
        )
        session.commit()

        matches = find_similar_by_embedding(
            session, vectors[1], threshold=0.85, limit=3
        )
        hit = next((m for m in matches if m.id == cand_id), None)
        if hit is None:
            session.delete(session.get(Candidate, cand_id))
            session.commit()
            raise SystemExit(f"expected pgvector hit for seeded candidate; got {matches}")

        print(
            f"pgvector_hit=ok similarity={hit.similarity:.4f} "
            f"table={hit.table} env={settings.app_env}"
        )

        session.delete(session.get(Candidate, cand_id))
        session.commit()

    print("smoke_embeddings=ok")


if __name__ == "__main__":
    main()
