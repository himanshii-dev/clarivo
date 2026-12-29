from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.models.models import (
    Flashcard,
    LearningProgress,
    QuizSession,
    RevisionSchedule,
    SavedNote,
    User,
)
from app.schemas.schemas import (
    ExplainRequest,
    FlashcardGenerateRequest,
    FlashcardReviewRequest,
    NotesGenerateRequest,
    QuizGenerateRequest,
    QuizSubmitRequest,
)
from app.services.learning_service import (
    explain_concept,
    generate_flashcards,
    generate_quiz,
    generate_smart_notes,
    review_flashcard_sm2,
    submit_quiz_answers,
)

router = APIRouter(prefix="/learning", tags=["Learning Studio"])


def _serialize_quiz(s: QuizSession) -> dict:
    return {
        "id": s.id,
        "video_id": s.video_id,
        "title": s.title,
        "difficulty": s.difficulty,
        "total_questions": s.total_questions,
        "correct_answers": s.correct_answers,
        "score_percent": s.score_percent,
        "completed_at": s.completed_at.isoformat() if s.completed_at else None,
        "created_at": s.created_at.isoformat(),
        "questions": [
            {
                "id": q.id,
                "question": q.question,
                "options": q.options,
                "correct_index": q.correct_index,
                "user_selected_index": q.user_selected_index,
                "is_correct": q.is_correct,
                "explanation": q.explanation,
                "topic": q.topic,
                "difficulty": q.difficulty,
                "source_timestamp": q.source_timestamp,
            }
            for q in s.questions
        ],
    }


def _serialize_card(c: Flashcard) -> dict:
    return {
        "id": c.id,
        "video_id": c.video_id,
        "topic": c.topic,
        "front": c.front,
        "back": c.back,
        "difficulty": c.difficulty,
        "source_timestamp": c.source_timestamp,
        "status": c.status,
        "ease_factor": c.ease_factor,
        "interval_days": c.interval_days,
        "repetitions": c.repetitions,
        "next_review_at": c.next_review_at.isoformat(),
    }


@router.post("/quiz")
def create_quiz(
    payload: QuizGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    session = generate_quiz(
        db=db,
        user_id=current_user.id,
        video_id=payload.video_id,
        difficulty=payload.difficulty,
        num_questions=payload.num_questions,
        topic=payload.topic,
    )
    return _serialize_quiz(session)


@router.get("/quizzes")
def list_quizzes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    sessions = (
        db.query(QuizSession)
        .filter(QuizSession.user_id == current_user.id)
        .order_by(QuizSession.created_at.desc())
        .limit(30)
        .all()
    )
    return [_serialize_quiz(s) for s in sessions]


@router.post("/quiz/{quiz_id}/submit")
def submit_quiz(
    quiz_id: str,
    payload: QuizSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    session = submit_quiz_answers(
        db=db,
        user_id=current_user.id,
        quiz_session_id=quiz_id,
        answers=payload.answers,
    )
    return _serialize_quiz(session)


@router.post("/flashcards")
def create_flashcards(
    payload: FlashcardGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    cards = generate_flashcards(
        db=db,
        user_id=current_user.id,
        video_id=payload.video_id,
        count=payload.count,
        topic=payload.topic,
    )
    return [_serialize_card(c) for c in cards]


@router.get("/flashcards")
def list_flashcards(
    video_id: str | None = Query(default=None),
    due_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    q = db.query(Flashcard).filter(Flashcard.user_id == current_user.id)
    if video_id:
        q = q.filter(Flashcard.video_id == video_id)
    if due_only:
        q = q.filter(Flashcard.next_review_at <= datetime.now(timezone.utc))
    cards = q.order_by(Flashcard.next_review_at.asc()).limit(100).all()
    return [_serialize_card(c) for c in cards]


@router.post("/flashcards/{card_id}/review")
def review_card(
    card_id: str,
    payload: FlashcardReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    card = review_flashcard_sm2(db=db, user_id=current_user.id, card_id=card_id, rating=payload.rating)
    return _serialize_card(card)


@router.delete("/flashcards/{card_id}")
def delete_card(
    card_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id).first()
    if not card:
        raise NotFoundError("Flashcard not found.")
    db.delete(card)
    db.commit()
    return {"message": "Flashcard deleted."}


@router.post("/notes")
def create_notes(
    payload: NotesGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    note = generate_smart_notes(
        db=db,
        user_id=current_user.id,
        video_id=payload.video_id,
        note_type=payload.note_type,
        topic=payload.topic,
    )
    return {
        "id": note.id,
        "video_id": note.video_id,
        "title": note.title,
        "content": note.content,
        "note_type": note.note_type,
        "tags": note.tags,
        "created_at": note.created_at.isoformat(),
    }


@router.post("/explain")
def explain(
    payload: ExplainRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return explain_concept(
        db=db,
        user_id=current_user.id,
        concept=payload.concept,
        mode=payload.mode,
        video_id=payload.video_id,
    )


@router.get("/progress")
def get_learning_progress(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    topics = (
        db.query(LearningProgress)
        .filter(LearningProgress.user_id == current_user.id)
        .order_by(LearningProgress.mastery_score.asc())
        .all()
    )
    quizzes = (
        db.query(QuizSession)
        .filter(QuizSession.user_id == current_user.id, QuizSession.completed_at.is_not(None))
        .all()
    )
    avg_score = (
        round(sum(q.score_percent or 0.0 for q in quizzes) / len(quizzes), 1) if quizzes else None
    )
    return {
        "completed_quizzes": len(quizzes),
        "average_quiz_score": avg_score,
        "topics": [
            {
                "id": t.id,
                "topic": t.topic,
                "attempts": t.attempts,
                "correct_attempts": t.correct_attempts,
                "mastery_score": t.mastery_score,
                "is_weak_topic": t.is_weak_topic,
                "last_reviewed_at": t.last_reviewed_at.isoformat() if t.last_reviewed_at else None,
            }
            for t in topics
        ],
    }


@router.get("/revision")
def get_revision_schedule(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    items = (
        db.query(RevisionSchedule)
        .filter(RevisionSchedule.user_id == current_user.id, RevisionSchedule.completed.is_(False))
        .order_by(RevisionSchedule.due_at.asc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": r.id,
            "topic": r.topic,
            "video_id": r.video_id,
            "reason": r.reason,
            "recommended_action": r.recommended_action,
            "due_at": r.due_at.isoformat(),
        }
        for r in items
    ]
