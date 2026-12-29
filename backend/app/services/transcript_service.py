from __future__ import annotations

import html
import re
from typing import Any, Dict, List, Tuple

from app.core.exceptions import TranscriptUnavailableError
from app.core.logging import get_logger

logger = get_logger("clarivo.transcript")


def clean_transcript_text(raw_text: str) -> str:
    """Clean HTML entities, bracketed audio cues, and normalize whitespace."""
    if not raw_text:
        return ""
    text = html.unescape(raw_text)
    text = text.replace("\n", " ").replace("\r", " ").replace("\xa0", " ")
    text = re.sub(r"\[(music|applause|laughter|inaudible|cheering)\]", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def extract_transcript(
    youtube_video_id: str,
    preferred_languages: Tuple[str, ...] = ("en", "en-US", "en-GB"),
) -> Tuple[List[Dict[str, Any]], str]:
    """
    Extract timestamp-preserved transcript segments using youtube-transcript-api.
    Handles disabled transcripts, missing languages, unavailable videos, and both
    v0.6.x and v1.x library APIs safely.
    """
    try:
        from youtube_transcript_api import (
            NoTranscriptFound,
            TranscriptsDisabled,
            VideoUnavailable,
            YouTubeTranscriptApi,
        )
    except ImportError as exc:
        raise TranscriptUnavailableError(
            "youtube-transcript-api is not installed in the backend environment."
        ) from exc

    raw_items: List[Dict[str, Any]] = []
    detected_language = "en"

    try:
        if hasattr(YouTubeTranscriptApi, "list_transcripts"):
            transcript_list = YouTubeTranscriptApi.list_transcripts(youtube_video_id)
            transcript = None
            try:
                transcript = transcript_list.find_manually_created_transcript(list(preferred_languages))
            except NoTranscriptFound:
                try:
                    transcript = transcript_list.find_generated_transcript(list(preferred_languages))
                except NoTranscriptFound:
                    # Fallback to first available transcript (translatable or native)
                    for candidate in transcript_list:
                        transcript = candidate
                        break
            if transcript is None:
                raise TranscriptUnavailableError("No transcript is available for this video.")
            detected_language = getattr(transcript, "language_code", "en")
            fetched = transcript.fetch()
            raw_items = list(fetched)
        else:
            api = YouTubeTranscriptApi()
            try:
                fetched = api.fetch(youtube_video_id, languages=list(preferred_languages))
            except NoTranscriptFound:
                transcript_list = api.list(youtube_video_id)
                transcript = None
                for candidate in transcript_list:
                    transcript = candidate
                    break
                if transcript is None:
                    raise
                fetched = transcript.fetch()
            detected_language = getattr(fetched, "language_code", "en")
            raw_items = [
                {
                    "text": getattr(s, "text", ""),
                    "start": getattr(s, "start", 0.0),
                    "duration": getattr(s, "duration", 0.0),
                }
                for s in fetched
            ]
    except TranscriptsDisabled as exc:
        raise TranscriptUnavailableError("Transcripts are disabled by the creator for this video.") from exc
    except VideoUnavailable as exc:
        raise TranscriptUnavailableError("This YouTube video is unavailable, private, or deleted.") from exc
    except NoTranscriptFound as exc:
        raise TranscriptUnavailableError(
            "No supported transcript language was found for this video."
        ) from exc
    except TranscriptUnavailableError:
        raise
    except Exception as exc:
        logger.warning("Transcript extraction error for %s: %s", youtube_video_id, exc)
        raise TranscriptUnavailableError(
            f"Unable to extract transcript for this video: {type(exc).__name__}."
        ) from exc

    segments: List[Dict[str, Any]] = []
    for idx, item in enumerate(raw_items):
        text = clean_transcript_text(str(item.get("text", "")))
        if not text:
            continue
        start_time = float(item.get("start", 0.0))
        duration = max(0.0, float(item.get("duration", 0.0)))
        end_time = round(start_time + duration, 2)
        segments.append(
            {
                "segment_index": len(segments),
                "start_time": round(start_time, 2),
                "end_time": end_time if end_time > start_time else round(start_time + 2.0, 2),
                "text": text,
            }
        )

    if not segments:
        raise TranscriptUnavailableError("The video transcript was empty after cleaning.")

    return segments, detected_language
