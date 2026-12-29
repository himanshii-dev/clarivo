from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from typing import List, Tuple

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.security import sanitize_untrusted_text
from app.models.models import SavedSummary, TranscriptChunk, UserActivity, Video
from app.prompts.templates import SUMMARY_PROMPT
from app.services.llm_service import llm_service
from app.services.youtube_service import format_timestamp

MAX_SINGLE_PASS_CHARS = 60_000


def _format_chunk_context(chunks: List[TranscriptChunk]) -> str:
    return "\n\n".join(
        f"[{format_timestamp(c.start_time)}] {sanitize_untrusted_text(c.text)}"
        for c in chunks
    )


def _summarize_batch(title: str, batch: List[TranscriptChunk]) -> Tuple[float, str]:
    batch_ctx = _format_chunk_context(batch)
    time_span = f"{format_timestamp(batch[0].start_time)} - {format_timestamp(batch[-1].end_time)}"
    partial = llm_service.generate(
        prompt=(
            f"Summarize section ({time_span}) of '{title}' concisely in English, "
            f"preserving key concepts, examples, and [MM:SS] timestamps.\n\n"
            f"<transcript_evidence>\n{batch_ctx}\n</transcript_evidence>"
        ),
        temperature=0.2,
    )
    return (batch[0].start_time, f"### Section {time_span}\n{partial}")


def generate_summary(
    db: Session,
    user_id: str,
    video_id: str,
    summary_type: str = "detailed",
    force_regenerate: bool = False,
) -> SavedSummary:
    video = db.query(Video).filter(Video.id == video_id, Video.user_id == user_id).first()
    if not video:
        raise NotFoundError("Video not found.")

    if not force_regenerate:
        existing = (
            db.query(SavedSummary)
            .filter(
                SavedSummary.user_id == user_id,
                SavedSummary.video_id == video.id,
                SavedSummary.summary_type == summary_type,
            )
            .order_by(SavedSummary.updated_at.desc())
            .first()
        )
        if existing:
            return existing

    chunks = (
        db.query(TranscriptChunk)
        .filter(TranscriptChunk.video_id == video.id, TranscriptChunk.user_id == user_id)
        .order_by(TranscriptChunk.chunk_index.asc())
        .all()
    )
    if not chunks:
        raise NotFoundError("No transcript chunks available for this video yet.")

    llm_service.ensure_configured()

    full_context = _format_chunk_context(chunks)
    if len(full_context) <= MAX_SINGLE_PASS_CHARS:
        # Fast single-pass summarization for standard videos (fits easily in Gemini Flash context)
        final_context = full_context
    else:
        # Parallel hierarchical map-reduce only for very long multi-hour videos
        batch_size = max(12, len(chunks) // 4 + 1)
        batches = [chunks[i : i + batch_size] for i in range(0, len(chunks), batch_size)]
        with ThreadPoolExecutor(max_workers=min(4, len(batches))) as pool:
            futures = [pool.submit(_summarize_batch, video.title, b) for b in batches]
            results = sorted((f.result() for f in futures), key=lambda x: x[0])
        final_context = "\n\n".join(text for _, text in results)

    content = llm_service.generate(
        prompt=SUMMARY_PROMPT.format(
            summary_type=summary_type.replace("_", " "),
            title=video.title,
            context=final_context,
        ),
        temperature=0.2,
    )

    summary = SavedSummary(
        user_id=user_id,
        video_id=video.id,
        summary_type=summary_type,
        title=f"{summary_type.title()} Summary — {video.title[:160]}",
        content=content,
        chapters=[],
        key_terms=[],
    )
    db.add(summary)
    db.add(
        UserActivity(
            user_id=user_id,
            action_type="summary_generated",
            video_id=video.id,
            metadata_json={"summary_type": summary_type},
        )
    )
    db.commit()
    db.refresh(summary)
    return summary
