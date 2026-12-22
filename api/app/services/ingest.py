"""Persist discovery candidates with exact URL + embedding near-dupe checks."""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.db.models.candidate import Candidate
from app.db.models.source import Source
from app.db.models.source_run import SourceRun
from app.db.models.tool import Tool
from app.db.session import get_engine
from app.services.dedupe import (
    DEFAULT_SIMILARITY_THRESHOLD,
    find_similar_by_embedding,
    is_near_duplicate_in_batch,
)
from app.services.embeddings import (
    EmbeddingsPaused,
    candidate_embed_text,
    embed_texts,
    embeddings_available,
    last_used,
)
from app.services import settings_store
from app.services.llm import ai_budget, log_embedding_call
from app.services.same_tool import dedupe_key, site_name_key
from app.sources.base import CandidateIn
from app.sources.url_normalize import normalize_website_url

logger = logging.getLogger("services.ingest")


@dataclass
class IngestResult:
    source_key: str
    found: int = 0
    new: int = 0
    skipped_dupes: int = 0
    skipped_near_dupes: int = 0
    skipped_invalid: int = 0
    source_run_id: str | None = None
    status: str = "success"
    error_message: str | None = None

    def as_dict(self) -> dict:
        return {
            "source_key": self.source_key,
            "found": self.found,
            "new": self.new,
            "skipped_dupes": self.skipped_dupes,
            "skipped_near_dupes": self.skipped_near_dupes,
            "skipped_invalid": self.skipped_invalid,
            "source_run_id": self.source_run_id,
            "status": self.status,
            "error_message": self.error_message,
        }


def ingest_candidates(items: list[CandidateIn], *, source_key: str) -> IngestResult:
    """Insert new candidates for a source. Exact + embedding near-dupe when available."""
    result = IngestResult(source_key=source_key, found=len(items))
    engine = get_engine()

    with Session(engine) as session:
        source = session.query(Source).filter(Source.key == source_key).one_or_none()
        if source is None:
            result.status = "error"
            result.error_message = f"Unknown source key: {source_key}"
            return result
        if not source.enabled:
            result.status = "error"
            result.error_message = f"Source disabled: {source_key}"
            return result

        run = SourceRun(
            id=uuid.uuid4(),
            source_id=source.id,
            status="running",
            found_count=len(items),
            new_count=0,
        )
        session.add(run)
        session.flush()
        result.source_run_id = str(run.id)

        try:
            # Everything ever found or listed (rejected and removed included) blocks a re-add.
            existing: set[str] = set()  # normalized URLs
            existing_keys: set[str] = set()  # same-tool rule 1
            existing_site_names: set[str] = set()  # same-tool rule 2
            known = session.query(
                Candidate.website_url_normalized, Candidate.dedupe_key, Candidate.name
            ).all() + session.query(Tool.website_url_normalized, Tool.dedupe_key, Tool.name).all()
            for url_norm, key, known_name in known:
                existing.add(url_norm)
                existing_keys.add(key or dedupe_key(url_norm) or url_norm)
                site_name = site_name_key(url_norm, known_name)
                if site_name:
                    existing_site_names.add(site_name)

            pending: list[dict] = []

            for item in items:
                normalized = normalize_website_url(str(item.website_url))
                if not normalized:
                    result.skipped_invalid += 1
                    continue
                key = dedupe_key(normalized) or normalized
                site_name = site_name_key(normalized, item.name)
                if (
                    normalized in existing
                    or key in existing_keys
                    or (site_name is not None and site_name in existing_site_names)
                ):
                    result.skipped_dupes += 1
                    continue
                # Also blocks a second copy inside this same batch.
                existing.add(normalized)
                existing_keys.add(key)
                if site_name:
                    existing_site_names.add(site_name)

                found_at = item.found_at
                if found_at.tzinfo is None:
                    found_at = found_at.replace(tzinfo=timezone.utc)
                listed_at = item.listed_at or found_at
                if listed_at.tzinfo is None:
                    listed_at = listed_at.replace(tzinfo=timezone.utc)

                name = (item.name or "").strip()[:512] or normalized
                raw_text = item.raw_text or ""
                pending.append(
                    {
                        "id": uuid.uuid4(),
                        "source_id": source.id,
                        "name": name,
                        "website_url": str(item.website_url).strip(),
                        "website_url_normalized": normalized,
                        "dedupe_key": key,
                        "raw_text": raw_text,
                        "found_at": found_at,
                        "listed_at": listed_at,
                        "status": "candidate",
                        "embedding": None,
                        "_embed_text": candidate_embed_text(
                            name=name,
                            website_url=normalized,
                            raw_text=raw_text,
                        ),
                    }
                )

            rows = _apply_embedding_dedupe(session, pending, result)

            inserted = 0
            if rows:
                stmt = (
                    insert(Candidate)
                    .values(rows)
                    .on_conflict_do_nothing(index_elements=["website_url_normalized"])
                    .returning(Candidate.id)
                )
                inserted_ids = session.execute(stmt).fetchall()
                inserted = len(inserted_ids)

            result.new = inserted
            result.skipped_dupes += max(0, len(rows) - inserted)

            run.status = "success"
            run.found_count = result.found
            run.new_count = result.new
            run.finished_at = datetime.now(timezone.utc)
            session.commit()
            result.status = "success"
        except Exception as exc:  # noqa: BLE001
            logger.exception("ingest failed for %s", source_key)
            session.rollback()
            with Session(engine) as err_session:
                run_row = err_session.get(SourceRun, uuid.UUID(result.source_run_id))
                if run_row:
                    run_row.status = "error"
                    run_row.error_message = type(exc).__name__
                    run_row.finished_at = datetime.now(timezone.utc)
                    run_row.found_count = result.found
                    run_row.new_count = result.new
                    err_session.commit()
            result.status = "error"
            result.error_message = type(exc).__name__

    return result


def _apply_embedding_dedupe(
    session: Session,
    pending: list[dict],
    result: IngestResult,
) -> list[dict]:
    """Embed pending rows, drop near-dupes, return insert-ready dicts (no private keys)."""
    if not pending:
        return []

    if not embeddings_available():
        logger.warning("embeddings unavailable; inserting without near-dupe check")
        return [_public_row(row) for row in pending]

    budget = ai_budget(session, settings_store.get_all(session))
    if budget.status:
        logger.info("%s; inserting without near-dupe check", budget.reason)
        return [_public_row(row) for row in pending]

    texts = [row["_embed_text"] for row in pending]
    try:
        vectors = embed_texts(texts)
    except EmbeddingsPaused:
        logger.info("free embeddings paused; inserting without near-dupe check")
        return [_public_row(row) for row in pending]
    except Exception:  # noqa: BLE001
        logger.exception("embedding batch failed; inserting without near-dupe check")
        return [_public_row(row) for row in pending]

    provider, model = last_used()
    log_embedding_call(session, texts, provider=provider, model=model)  # saved with the new rows

    if len(vectors) != len(pending):
        logger.error("embedding count mismatch; inserting without near-dupe check")
        return [_public_row(row) for row in pending]

    accepted: list[dict] = []
    accepted_embeddings: list[list[float]] = []

    for row, vector in zip(pending, vectors, strict=True):
        row["embedding"] = vector

        if is_near_duplicate_in_batch(
            vector,
            accepted_embeddings,
            threshold=DEFAULT_SIMILARITY_THRESHOLD,
        ):
            result.skipped_near_dupes += 1
            continue

        similar = find_similar_by_embedding(
            session,
            vector,
            threshold=DEFAULT_SIMILARITY_THRESHOLD,
            limit=1,
        )
        if similar:
            result.skipped_near_dupes += 1
            logger.info(
                "near-dupe skip %s ~ %s/%s (sim=%.3f)",
                row["website_url_normalized"],
                similar[0].table,
                similar[0].website_url_normalized,
                similar[0].similarity,
            )
            continue

        accepted.append(_public_row(row))
        accepted_embeddings.append(vector)

    return accepted


def _public_row(row: dict) -> dict:
    return {k: v for k, v in row.items() if not k.startswith("_")}
