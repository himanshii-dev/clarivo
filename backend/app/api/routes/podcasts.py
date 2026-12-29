from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.models.models import Podcast, User
from app.schemas.schemas import PodcastGenerateRequest
from app.services.podcast_service import generate_podcast

router = APIRouter(prefix="/podcasts", tags=["AI Podcasts"])


def _serialize(p: Podcast) -> dict:
    return {
        "id": p.id,
        "video_ids": p.video_ids,
        "title": p.title,
        "status": p.status,
        "script": p.script,
        "key_takeaways": p.key_takeaways,
        "audio_url": p.audio_url,
        "tts_status_message": p.tts_status_message,
        "created_at": p.created_at.isoformat(),
    }


@router.post("/generate")
def create_podcast(
    payload: PodcastGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    podcast = generate_podcast(
        db=db,
        user_id=current_user.id,
        video_ids=payload.video_ids,
        title=payload.title,
        duration_style=payload.duration_style,
    )
    return _serialize(podcast)


@router.get("")
def list_podcasts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    items = (
        db.query(Podcast)
        .filter(Podcast.user_id == current_user.id)
        .order_by(Podcast.created_at.desc())
        .limit(20)
        .all()
    )
    return [_serialize(p) for p in items]


@router.get("/{podcast_id}")
def get_podcast(
    podcast_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    p = db.query(Podcast).filter(Podcast.id == podcast_id, Podcast.user_id == current_user.id).first()
    if not p:
        raise NotFoundError("Podcast not found.")
    return _serialize(p)
