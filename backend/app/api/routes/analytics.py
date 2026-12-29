from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.database.session import get_db
from app.models.models import (
    ChatMessage,
    ChatSession,
    Concept,
    Flashcard,
    LearningProgress,
    QuizSession,
    RAGEvaluationLog,
    SavedAnswer,
    SavedNote,
    SavedSummary,
    User,
    UserActivity,
    Video,
)

router = APIRouter(prefix="/analytics", tags=["Analytics & Evaluation"])


@router.get("/dashboard")
def get_dashboard_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    uid = current_user.id
    videos = db.query(Video).filter(Video.user_id == uid).order_by(Video.created_at.desc()).all()
    processed_videos = [v for v in videos if v.status == "completed"]
    recently_watched = sorted(
        [v for v in videos if v.last_watched_at is not None],
        key=lambda x: x.last_watched_at,
        reverse=True,
    )[:5]

    total_questions = (
        db.query(ChatMessage)
        .join(ChatSession, ChatSession.id == ChatMessage.session_id)
        .filter(ChatSession.user_id == uid, ChatMessage.role == "user")
        .count()
    )
    saved_summaries_count = db.query(SavedSummary).filter(SavedSummary.user_id == uid).count()
    saved_notes_count = db.query(SavedNote).filter(SavedNote.user_id == uid).count()
    saved_answers_count = db.query(SavedAnswer).filter(SavedAnswer.user_id == uid).count()
    concepts_count = db.query(Concept).filter(Concept.user_id == uid).count()
    flashcards_count = db.query(Flashcard).filter(Flashcard.user_id == uid).count()
    completed_quizzes = (
        db.query(QuizSession)
        .filter(QuizSession.user_id == uid, QuizSession.completed_at.is_not(None))
        .count()
    )

    # 14-day activity series + 180-day LeetCode-style heatmap from real DB rows
    now = datetime.now(timezone.utc)
    start_date = now - timedelta(days=13)
    heatmap_start = now - timedelta(days=179)
    all_recent_activities = (
        db.query(UserActivity)
        .filter(UserActivity.user_id == uid, UserActivity.created_at >= heatmap_start)
        .all()
    )
    full_day_counts = Counter(a.created_at.strftime("%Y-%m-%d") for a in all_recent_activities)
    activity_series = []
    for i in range(14):
        d = (start_date + timedelta(days=i)).strftime("%Y-%m-%d")
        label = (start_date + timedelta(days=i)).strftime("%b %d")
        activity_series.append({"date": d, "label": label, "actions": full_day_counts.get(d, 0)})

    heatmap_days = []
    active_days = 0
    max_streak = 0
    running = 0
    for i in range(180):
        dt = heatmap_start + timedelta(days=i)
        d = dt.strftime("%Y-%m-%d")
        cnt = full_day_counts.get(d, 0)
        if cnt > 0:
            active_days += 1
            running += 1
            if running > max_streak:
                max_streak = running
        else:
            running = 0
        heatmap_days.append(
            {
                "date": d,
                "month": dt.strftime("%b"),
                "year": dt.year,
                "day": dt.day,
                "weekday": dt.weekday(),  # 0=Mon .. 6=Sun
                "actions": cnt,
            }
        )

    # Current streak ending today or yesterday
    current_streak = 0
    today_str = now.strftime("%Y-%m-%d")
    yesterday_str = (now - timedelta(days=1)).strftime("%Y-%m-%d")
    cursor = now if full_day_counts.get(today_str, 0) > 0 else (now - timedelta(days=1) if full_day_counts.get(yesterday_str, 0) > 0 else None)
    if cursor is not None:
        while full_day_counts.get(cursor.strftime("%Y-%m-%d"), 0) > 0:
            current_streak += 1
            cursor -= timedelta(days=1)

    streak_stats = {
        "current_streak": current_streak,
        "max_streak": max_streak,
        "active_days": active_days,
        "total_actions": sum(full_day_counts.values()),
        "today_actions": full_day_counts.get(today_str, 0),
    }

    # Real learning progress summary
    progress_rows = db.query(LearningProgress).filter(LearningProgress.user_id == uid).all()
    avg_mastery = (
        round(sum(p.mastery_score for p in progress_rows) / len(progress_rows), 1)
        if progress_rows
        else 0.0
    )

    recent_summaries = (
        db.query(SavedSummary)
        .filter(SavedSummary.user_id == uid)
        .order_by(SavedSummary.created_at.desc())
        .limit(4)
        .all()
    )

    return {
        "stats": {
            "total_videos": len(videos),
            "processed_videos": len(processed_videos),
            "total_questions": total_questions,
            "saved_insights": saved_summaries_count + saved_notes_count + saved_answers_count,
            "concepts_mapped": concepts_count,
            "flashcards_count": flashcards_count,
            "completed_quizzes": completed_quizzes,
            "average_mastery": avg_mastery,
        },
        "activity_series": activity_series,
        "heatmap_days": heatmap_days,
        "streak_stats": streak_stats,
        "recent_videos": [
            {
                "id": v.id,
                "title": v.title,
                "channel_name": v.channel_name,
                "thumbnail_url": v.thumbnail_url,
                "status": v.status,
                "progress_percent": v.progress_percent,
                "chunk_count": v.chunk_count,
                "created_at": v.created_at.isoformat(),
            }
            for v in videos[:6]
        ],
        "recently_watched": [
            {
                "id": v.id,
                "title": v.title,
                "thumbnail_url": v.thumbnail_url,
                "last_playback_seconds": v.last_playback_seconds,
            }
            for v in recently_watched
        ],
        "recent_summaries": [
            {
                "id": s.id,
                "video_id": s.video_id,
                "title": s.title,
                "summary_type": s.summary_type,
                "created_at": s.created_at.isoformat(),
            }
            for s in recent_summaries
        ],
    }


@router.get("/rag")
def get_rag_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    uid = current_user.id
    logs = (
        db.query(RAGEvaluationLog)
        .filter(RAGEvaluationLog.user_id == uid)
        .order_by(RAGEvaluationLog.created_at.desc())
        .limit(100)
        .all()
    )
    settings = get_settings()
    if not logs:
        return {
            "total_queries": 0,
            "avg_relevance_score": 0.0,
            "avg_retrieval_latency_ms": 0.0,
            "avg_total_latency_ms": 0.0,
            "cache_hit_rate": 0.0,
            "sufficiency_rate": 0.0,
            "total_tokens_estimated": 0,
            "failed_queries": 0,
            "service_status": {
                "gemini_configured": settings.is_gemini_configured,
                "youtube_api_configured": settings.is_youtube_api_configured,
                "tts_configured": settings.is_tts_configured,
            },
            "recent_traces": [],
        }

    n = len(logs)
    return {
        "total_queries": n,
        "avg_relevance_score": round(sum(l.avg_relevance_score for l in logs) / n, 3),
        "avg_retrieval_latency_ms": round(sum(l.retrieval_latency_ms for l in logs) / n, 1),
        "avg_total_latency_ms": round(sum(l.total_latency_ms for l in logs) / n, 1),
        "cache_hit_rate": round((sum(1 for l in logs if l.cache_hit) / n) * 100.0, 1),
        "sufficiency_rate": round((sum(1 for l in logs if l.sufficient_evidence) / n) * 100.0, 1),
        "total_tokens_estimated": sum(l.token_estimate for l in logs),
        "failed_queries": sum(1 for l in logs if l.failed),
        "service_status": {
            "gemini_configured": settings.is_gemini_configured,
            "youtube_api_configured": settings.is_youtube_api_configured,
            "tts_configured": settings.is_tts_configured,
        },
        "recent_traces": [
            {
                "id": l.id,
                "query": l.query,
                "rewritten_query": l.rewritten_query,
                "retrieved_count": l.retrieved_count,
                "verified_citation_count": l.verified_citation_count,
                "avg_relevance_score": l.avg_relevance_score,
                "retrieval_latency_ms": l.retrieval_latency_ms,
                "total_latency_ms": l.total_latency_ms,
                "cache_hit": l.cache_hit,
                "sufficient_evidence": l.sufficient_evidence,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs[:25]
        ],
    }
