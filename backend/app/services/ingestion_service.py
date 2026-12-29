from __future__ import annotations

import uuid

from app.core.logging import get_logger
from app.database.session import SessionLocal
from app.models.models import (
    TranscriptChunk,
    TranscriptSegment,
    UserActivity,
    Video,
    VideoMetadata,
)
from app.services.chunking_service import build_timestamped_chunks
from app.services.transcript_service import extract_transcript
from app.services.vector_store_service import vector_store
from app.services.youtube_service import fetch_video_metadata

logger = get_logger("clarivo.ingestion")


def run_video_ingestion_pipeline(video_id: str, user_id: str) -> None:
    """
    Full background video ingestion pipeline:
    metadata extraction -> transcript extraction -> cleaning -> semantic chunking
    -> embedding generation -> persistent vector storage -> completion.
    Never marks a video as completed until all required stages succeed.
    """
    db = SessionLocal()
    try:
        video = db.query(Video).filter(Video.id == video_id, Video.user_id == user_id).first()
        if not video:
            logger.warning("Ingestion aborted: video %s not found for user %s", video_id, user_id)
            return

        # Stage 1: Metadata
        video.status = "extracting_metadata"
        video.progress_percent = 15
        video.status_message = "Extracting video metadata..."
        video.error_message = None
        db.commit()

        meta = fetch_video_metadata(video.youtube_video_id)
        video.title = meta["title"]
        video.channel_name = meta["channel_name"]
        video.thumbnail_url = meta["thumbnail_url"]
        video.duration_seconds = meta.get("duration_seconds")

        existing_meta = db.query(VideoMetadata).filter(VideoMetadata.video_id == video.id).first()
        if existing_meta:
            existing_meta.description = meta.get("description", "")
            existing_meta.published_at = meta.get("published_at")
            existing_meta.view_count = meta.get("view_count")
            existing_meta.raw_metadata = meta.get("raw_metadata", {})
        else:
            db.add(
                VideoMetadata(
                    video_id=video.id,
                    description=meta.get("description", ""),
                    published_at=meta.get("published_at"),
                    view_count=meta.get("view_count"),
                    raw_metadata=meta.get("raw_metadata", {}),
                )
            )
        db.commit()

        # Stage 2: Transcript Extraction & Cleaning
        video.status = "extracting_transcript"
        video.progress_percent = 40
        video.status_message = "Extracting and cleaning timestamped transcript..."
        db.commit()

        segments, detected_lang = extract_transcript(video.youtube_video_id)
        video.language = detected_lang

        # Clear any prior partial segments/chunks if retrying
        db.query(TranscriptSegment).filter(TranscriptSegment.video_id == video.id).delete()
        db.query(TranscriptChunk).filter(TranscriptChunk.video_id == video.id).delete()
        db.flush()

        for seg in segments:
            db.add(
                TranscriptSegment(
                    video_id=video.id,
                    user_id=user_id,
                    segment_index=seg["segment_index"],
                    start_time=seg["start_time"],
                    end_time=seg["end_time"],
                    text=seg["text"],
                )
            )
        video.segment_count = len(segments)
        db.commit()

        # Stage 3: Timestamp-Aware Chunking
        video.status = "chunking"
        video.progress_percent = 65
        video.status_message = "Building semantic chunks with timestamps..."
        db.commit()

        chunk_dicts = build_timestamped_chunks(segments)
        if not chunk_dicts:
            raise RuntimeError("No chunks could be generated from transcript.")

        chunk_records_for_vectors = []
        for c in chunk_dicts:
            chunk_id = str(uuid.uuid4())
            vector_id = f"{video.id}:{c['chunk_index']}"
            db.add(
                TranscriptChunk(
                    id=chunk_id,
                    video_id=video.id,
                    user_id=user_id,
                    chunk_index=c["chunk_index"],
                    start_time=c["start_time"],
                    end_time=c["end_time"],
                    text=c["text"],
                    parent_text=c["parent_text"],
                    token_estimate=c["token_estimate"],
                    vector_id=vector_id,
                )
            )
            chunk_records_for_vectors.append(
                {
                    "id": chunk_id,
                    "vector_id": vector_id,
                    "chunk_index": c["chunk_index"],
                    "start_time": c["start_time"],
                    "end_time": c["end_time"],
                    "text": c["text"],
                }
            )
        db.commit()

        # Stage 4: Embedding Generation & Persistent Vector Storage
        video.status = "embedding"
        video.progress_percent = 85
        video.status_message = "Generating embeddings and indexing in vector store..."
        db.commit()

        indexed_count = vector_store.upsert_chunks(
            user_id=user_id,
            video_id=video.id,
            chunks=chunk_records_for_vectors,
        )

        # Stage 5: Completed
        video.chunk_count = indexed_count
        video.status = "completed"
        video.progress_percent = 100
        video.status_message = f"Ready — {indexed_count} chunks indexed from {len(segments)} segments."
        db.add(
            UserActivity(
                user_id=user_id,
                action_type="video_processed",
                video_id=video.id,
                metadata_json={"chunk_count": indexed_count, "segment_count": len(segments)},
            )
        )
        db.commit()
        logger.info("Video %s ingested successfully (%d chunks).", video.id, indexed_count)

    except Exception as exc:
        logger.error("Video ingestion failed for %s: %s", video_id, exc)
        db.rollback()
        video = db.query(Video).filter(Video.id == video_id, Video.user_id == user_id).first()
        if video:
            video.status = "failed"
            video.progress_percent = 0
            video.status_message = "Processing failed."
            video.error_message = str(exc)
            db.commit()
    finally:
        db.close()
