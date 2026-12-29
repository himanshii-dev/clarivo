from __future__ import annotations

from typing import Dict, List

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.security import sanitize_untrusted_text
from app.models.models import Concept, ConceptRelationship, TranscriptChunk, Video
from app.prompts.templates import CONCEPT_EXTRACTION_PROMPT
from app.services.llm_service import llm_service
from app.services.youtube_service import format_timestamp


def extract_concepts_for_video(
    db: Session,
    user_id: str,
    video_id: str,
) -> Dict[str, List]:
    video = db.query(Video).filter(Video.id == video_id, Video.user_id == user_id).first()
    if not video:
        raise NotFoundError("Video not found.")

    chunks = (
        db.query(TranscriptChunk)
        .filter(TranscriptChunk.video_id == video.id, TranscriptChunk.user_id == user_id)
        .order_by(TranscriptChunk.chunk_index.asc())
        .all()
    )
    if not chunks:
        raise NotFoundError("Transcript chunks not available for concept extraction.")

    # Sample evenly across the video if very long to keep context bounded
    selected = chunks if len(chunks) <= 14 else chunks[:: max(1, len(chunks) // 14)][:14]
    context = "\n\n".join(
        f"[{format_timestamp(c.start_time)}] {sanitize_untrusted_text(c.text)}"
        for c in selected
    )

    try:
        parsed = llm_service.generate_json(
            CONCEPT_EXTRACTION_PROMPT.format(context=context)
            + "\n\nIMPORTANT: Return concept names and explanations in clear English (translate if the transcript is in another language).",
            temperature=0.1,
        )
    except ValueError as exc:
        raise RuntimeError("Could not parse concepts returned by the AI model. Please try again.") from exc

    concept_map: Dict[str, Concept] = {}
    existing_user_concepts = db.query(Concept).filter(Concept.user_id == user_id).all()
    for ec in existing_user_concepts:
        concept_map[ec.normalized_name] = ec

    created_nodes: List[Concept] = []
    for raw in parsed.get("concepts", [])[:15]:
        name = str(raw.get("name") or "").strip()
        if not name:
            continue
        norm = name.lower()
        ts_val = float(raw.get("timestamp_seconds") or 0.0)
        ts_entry = {"video_id": video.id, "video_title": video.title, "seconds": ts_val}

        if norm in concept_map:
            node = concept_map[norm]
            if video.id not in (node.source_video_ids or []):
                node.source_video_ids = list(node.source_video_ids or []) + [video.id]
            existing_ts = list(node.timestamps or [])
            if not any(t.get("video_id") == video.id and abs(t.get("seconds", 0) - ts_val) < 5 for t in existing_ts):
                existing_ts.append(ts_entry)
                node.timestamps = existing_ts
        else:
            node = Concept(
                user_id=user_id,
                video_id=video.id,
                name=name,
                normalized_name=norm,
                category=str(raw.get("category") or "concept")[:60],
                simple_explanation=str(raw.get("simple_explanation") or ""),
                detailed_explanation=str(raw.get("detailed_explanation") or ""),
                source_video_ids=[video.id],
                timestamps=[ts_entry],
                practice_questions=[str(q) for q in (raw.get("practice_questions") or [])[:4]],
                importance=min(1.0, max(0.1, float(raw.get("importance") or 0.6))),
            )
            db.add(node)
            db.flush()
            concept_map[norm] = node
        created_nodes.append(node)

    created_edges: List[ConceptRelationship] = []
    for rel in parsed.get("relationships", [])[:25]:
        src_norm = str(rel.get("source") or "").strip().lower()
        tgt_norm = str(rel.get("target") or "").strip().lower()
        if not src_norm or not tgt_norm or src_norm == tgt_norm:
            continue
        src = concept_map.get(src_norm)
        tgt = concept_map.get(tgt_norm)
        if not src or not tgt:
            continue
        exists = (
            db.query(ConceptRelationship)
            .filter(
                ConceptRelationship.user_id == user_id,
                ConceptRelationship.source_concept_id == src.id,
                ConceptRelationship.target_concept_id == tgt.id,
            )
            .first()
        )
        if exists:
            continue
        edge = ConceptRelationship(
            user_id=user_id,
            source_concept_id=src.id,
            target_concept_id=tgt.id,
            relation_type=str(rel.get("relation_type") or "related_to")[:60],
            evidence=str(rel.get("evidence") or ""),
            is_grounded=bool(rel.get("evidence")),
        )
        db.add(edge)
        created_edges.append(edge)

    db.commit()
    return {"nodes": created_nodes, "edges": created_edges}
