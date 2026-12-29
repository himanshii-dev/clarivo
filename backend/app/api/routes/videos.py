from __future__ import annotations

from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.models.models import TranscriptSegment, User, Video
from app.schemas.schemas import (
    TranscriptSegmentResponse,
    VideoProcessRequest,
    VideoResponse,
    VideoStatusResponse,
    VideoUpdateRequest,
)
from app.services.ingestion_service import run_video_ingestion_pipeline
from app.services.vector_store_service import vector_store
from app.services.youtube_service import extract_video_id

router = APIRouter(prefix="/videos", tags=["Videos"])


@router.post("/process", response_model=VideoResponse, status_code=status.HTTP_202_ACCEPTED)
def process_video(
    payload: VideoProcessRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VideoResponse:
    yt_id = extract_video_id(payload.url)
    canonical_url = f"https://www.youtube.com/watch?v={yt_id}"

    # Duplicate detection per user
    existing = (
        db.query(Video)
        .filter(Video.user_id == current_user.id, Video.youtube_video_id == yt_id)
        .first()
    )
    if existing:
        if existing.status == "failed":
            existing.status = "queued"
            existing.progress_percent = 0
            existing.status_message = "Retrying processing..."
            existing.error_message = None
            db.commit()
            db.refresh(existing)
            background_tasks.add_task(run_video_ingestion_pipeline, existing.id, current_user.id)
        return VideoResponse.model_validate(existing)

    video = Video(
        user_id=current_user.id,
        youtube_video_id=yt_id,
        source_url=canonical_url,
        title=f"Processing video ({yt_id})...",
        thumbnail_url=f"https://i.ytimg.com/vi/{yt_id}/hqdefault.jpg",
        status="queued",
        progress_percent=5,
        status_message="Queued for ingestion...",
        tags=payload.tags[:10],
    )
    db.add(video)
    db.commit()
    db.refresh(video)

    background_tasks.add_task(run_video_ingestion_pipeline, video.id, current_user.id)
    return VideoResponse.model_validate(video)


@router.get("", response_model=List[VideoResponse])
def list_videos(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    favorite_only: bool = Query(default=False),
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[VideoResponse]:
    q = db.query(Video).filter(Video.user_id == current_user.id)
    if favorite_only:
        q = q.filter(Video.is_favorite.is_(True))
    if status_filter:
        q = q.filter(Video.status == status_filter)
    videos = q.order_by(Video.created_at.desc()).offset(offset).limit(limit).all()
    return [VideoResponse.model_validate(v) for v in videos]


@router.get("/{video_id}", response_model=VideoResponse)
def get_video(
    video_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VideoResponse:
    video = db.query(Video).filter(Video.id == video_id, Video.user_id == current_user.id).first()
    if not video:
        raise NotFoundError("Video not found.")
    return VideoResponse.model_validate(video)


@router.patch("/{video_id}", response_model=VideoResponse)
def update_video(
    video_id: str,
    payload: VideoUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VideoResponse:
    video = db.query(Video).filter(Video.id == video_id, Video.user_id == current_user.id).first()
    if not video:
        raise NotFoundError("Video not found.")
    if payload.title is not None:
        video.title = payload.title.strip()
    if payload.is_favorite is not None:
        video.is_favorite = payload.is_favorite
    if payload.tags is not None:
        video.tags = payload.tags[:15]
    if payload.last_playback_seconds is not None:
        video.last_playback_seconds = payload.last_playback_seconds
        video.last_watched_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(video)
    return VideoResponse.model_validate(video)


@router.delete("/{video_id}")
def delete_video(
    video_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    video = db.query(Video).filter(Video.id == video_id, Video.user_id == current_user.id).first()
    if not video:
        raise NotFoundError("Video not found.")
    vector_store.delete_video_vectors(user_id=current_user.id, video_id=video.id)
    db.delete(video)
    db.commit()
    return {"message": "Video and associated vector embeddings deleted."}


@router.get("/{video_id}/status", response_model=VideoStatusResponse)
def get_video_status(
    video_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VideoStatusResponse:
    video = db.query(Video).filter(Video.id == video_id, Video.user_id == current_user.id).first()
    if not video:
        raise NotFoundError("Video not found.")
    return VideoStatusResponse(
        id=video.id,
        status=video.status,
        progress_percent=video.progress_percent,
        status_message=video.status_message,
        error_message=video.error_message,
        chunk_count=video.chunk_count,
        segment_count=video.segment_count,
    )


@router.get("/{video_id}/transcript", response_model=List[TranscriptSegmentResponse])
def get_video_transcript(
    video_id: str,
    q: str | None = Query(default=None, max_length=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[TranscriptSegmentResponse]:
    video = db.query(Video).filter(Video.id == video_id, Video.user_id == current_user.id).first()
    if not video:
        raise NotFoundError("Video not found.")
    query = db.query(TranscriptSegment).filter(
        TranscriptSegment.video_id == video.id,
        TranscriptSegment.user_id == current_user.id,
    )
    if q and q.strip():
        query = query.filter(TranscriptSegment.text.ilike(f"%{q.strip()}%"))
    segments = query.order_by(TranscriptSegment.segment_index.asc()).all()
    return [TranscriptSegmentResponse.model_validate(s) for s in segments]
