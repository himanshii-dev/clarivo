from __future__ import annotations

import re
from typing import Any, Dict, Optional
from urllib.parse import parse_qs, urlparse

import httpx

from app.core.config import get_settings
from app.core.exceptions import ClarivoException
from app.core.logging import get_logger

logger = get_logger("clarivo.youtube")

YOUTUBE_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{11}$")
ALLOWED_YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtu.be",
    "music.youtube.com",
}


def extract_video_id(url: str) -> str:
    """
    Extract a validated 11-character YouTube video ID from:
    - youtube.com/watch?v=...
    - youtu.be/...
    - youtube.com/shorts/...
    - youtube.com/embed/...
    - youtube.com/live/...
    with optional extra query parameters.
    """
    if not url or not isinstance(url, str):
        raise ClarivoException("Please provide a valid YouTube URL.")

    raw = url.strip()
    if not raw.startswith(("http://", "https://")):
        raw = f"https://{raw}"

    parsed = urlparse(raw)
    host = (parsed.hostname or "").lower()
    if host not in ALLOWED_YOUTUBE_HOSTS:
        raise ClarivoException("Only valid YouTube URLs are supported (youtube.com or youtu.be).")

    video_id: Optional[str] = None
    if host in ("youtu.be", "www.youtu.be"):
        video_id = parsed.path.lstrip("/").split("/")[0]
    elif parsed.path == "/watch":
        qs = parse_qs(parsed.query)
        values = qs.get("v")
        if values:
            video_id = values[0]
    else:
        for prefix in ("/shorts/", "/embed/", "/live/", "/v/"):
            if parsed.path.startswith(prefix):
                video_id = parsed.path[len(prefix) :].split("/")[0]
                break

    if not video_id or not YOUTUBE_ID_PATTERN.match(video_id):
        raise ClarivoException("Could not extract a valid 11-character YouTube video ID from this URL.")

    return video_id


def parse_iso8601_duration(duration: str) -> Optional[int]:
    """Convert YouTube ISO-8601 duration (e.g. PT1H2M30S) into total seconds."""
    if not duration:
        return None
    match = re.match(r"^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$", duration)
    if not match:
        return None
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return hours * 3600 + minutes * 60 + seconds


def format_timestamp(seconds: float) -> str:
    """Format seconds into MM:SS or H:MM:SS."""
    total = max(0, int(seconds))
    h, rem = divmod(total, 3600)
    m, s = divmod(rem, 60)
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


def build_youtube_timestamp_url(youtube_video_id: str, start_seconds: float) -> str:
    return f"https://www.youtube.com/watch?v={youtube_video_id}&t={max(0, int(start_seconds))}s"


def fetch_video_metadata(youtube_video_id: str) -> Dict[str, Any]:
    """
    Fetch video metadata using YouTube Data API v3 when YOUTUBE_API_KEY is configured,
    otherwise fall back gracefully to YouTube oEmbed (no API key required).
    """
    settings = get_settings()
    canonical_url = f"https://www.youtube.com/watch?v={youtube_video_id}"
    fallback_thumbnail = f"https://i.ytimg.com/vi/{youtube_video_id}/hqdefault.jpg"

    metadata: Dict[str, Any] = {
        "title": f"YouTube Video ({youtube_video_id})",
        "channel_name": "Unknown Channel",
        "thumbnail_url": fallback_thumbnail,
        "duration_seconds": None,
        "description": "",
        "published_at": None,
        "view_count": None,
        "raw_metadata": {"source": "fallback"},
    }

    if settings.is_youtube_api_configured:
        try:
            with httpx.Client(timeout=12.0) as client:
                resp = client.get(
                    "https://www.googleapis.com/youtube/v3/videos",
                    params={
                        "part": "snippet,contentDetails,statistics",
                        "id": youtube_video_id,
                        "key": settings.youtube_api_key,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    items = data.get("items") or []
                    if not items:
                        raise ClarivoException(
                            "This YouTube video appears to be deleted, private, or unavailable.",
                            status_code=404,
                        )
                    item = items[0]
                    snippet = item.get("snippet", {})
                    content_details = item.get("contentDetails", {})
                    stats = item.get("statistics", {})
                    thumbs = snippet.get("thumbnails", {})
                    best_thumb = (
                        thumbs.get("maxres", {}).get("url")
                        or thumbs.get("high", {}).get("url")
                        or thumbs.get("medium", {}).get("url")
                        or fallback_thumbnail
                    )
                    metadata.update(
                        {
                            "title": snippet.get("title") or metadata["title"],
                            "channel_name": snippet.get("channelTitle") or metadata["channel_name"],
                            "thumbnail_url": best_thumb,
                            "duration_seconds": parse_iso8601_duration(content_details.get("duration", "")),
                            "description": snippet.get("description", ""),
                            "published_at": snippet.get("publishedAt"),
                            "view_count": int(stats["viewCount"]) if stats.get("viewCount") else None,
                            "raw_metadata": {"source": "youtube_data_api_v3"},
                        }
                    )
                    return metadata
        except ClarivoException:
            raise
        except Exception as exc:
            logger.warning("YouTube Data API lookup failed for %s: %s", youtube_video_id, exc)

    # Graceful oEmbed fallback (works without API key for public videos)
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(
                "https://www.youtube.com/oembed",
                params={"url": canonical_url, "format": "json"},
            )
            if resp.status_code == 200:
                data = resp.json()
                metadata.update(
                    {
                        "title": data.get("title") or metadata["title"],
                        "channel_name": data.get("author_name") or metadata["channel_name"],
                        "thumbnail_url": data.get("thumbnail_url") or fallback_thumbnail,
                        "raw_metadata": {"source": "oembed"},
                    }
                )
            elif resp.status_code == 404:
                raise ClarivoException(
                    "This YouTube video could not be found. It may be private or deleted.",
                    status_code=404,
                )
    except ClarivoException:
        raise
    except Exception as exc:
        logger.warning("oEmbed fallback failed for %s: %s", youtube_video_id, exc)

    return metadata
