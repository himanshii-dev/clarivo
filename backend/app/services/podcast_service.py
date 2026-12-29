from __future__ import annotations

from typing import List

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import NotFoundError
from app.core.security import sanitize_untrusted_text
from app.models.models import Podcast, TranscriptChunk, Video
from app.prompts.templates import PODCAST_SCRIPT_PROMPT
from app.services.llm_service import llm_service


def generate_podcast(
    db: Session,
    user_id: str,
    video_ids: List[str],
    title: str | None = None,
    duration_style: str = "concise",
) -> Podcast:
    settings = get_settings()
    videos = db.query(Video).filter(Video.user_id == user_id, Video.id.in_(video_ids)).all()
    if not videos:
        raise NotFoundError("No accessible videos found for podcast generation.")

    chunks = (
        db.query(TranscriptChunk)
        .filter(TranscriptChunk.user_id == user_id, TranscriptChunk.video_id.in_([v.id for v in videos]))
        .order_by(TranscriptChunk.video_id, TranscriptChunk.chunk_index)
        .limit(18)
        .all()
    )
    context = "\n\n".join(sanitize_untrusted_text(c.text) for c in chunks)
    parsed = llm_service.generate_json(
        PODCAST_SCRIPT_PROMPT.format(duration_style=duration_style, context=context),
        temperature=0.4,
    )

    tts_msg = (
        "TTS provider configured. Ready for audio synthesis."
        if settings.is_tts_configured
        else "Script generated. Audio synthesis requires TTS_PROVIDER with ELEVENLABS_API_KEY or OPENAI_API_KEY in backend/.env."
    )

    podcast = Podcast(
        user_id=user_id,
        video_ids=[v.id for v in videos],
        title=title or str(parsed.get("title") or f"CLARIVO Brief — {videos[0].title[:80]}"),
        status="script_ready",
        script=parsed.get("script") or [],
        key_takeaways=[str(t) for t in (parsed.get("key_takeaways") or [])],
        audio_url=None,
        tts_status_message=tts_msg,
    )
    db.add(podcast)
    db.commit()
    db.refresh(podcast)
    return podcast
