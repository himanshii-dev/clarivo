from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.models.models import (
    Collection,
    CollectionVideo,
    SavedAnswer,
    SavedNote,
    SavedSummary,
    User,
    Video,
)
from app.schemas.schemas import (
    CollectionAddVideoRequest,
    CollectionCreateRequest,
    NoteUpdateRequest,
    SaveAnswerRequest,
)
from app.services.hybrid_retrieval_service import hybrid_retrieve
from app.services.youtube_service import build_youtube_timestamp_url

router = APIRouter(tags=["Library & Saved Knowledge"])


@router.get("/library/search")
def semantic_library_search(
    q: str = Query(min_length=1, max_length=300),
    collection_id: str | None = Query(default=None),
    source_type: str = Query(default="all", pattern="^(all|videos|chunks|summaries|notes|answers)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    allowed_video_ids = None
    if collection_id:
        col = (
            db.query(Collection)
            .filter(Collection.id == collection_id, Collection.user_id == current_user.id)
            .first()
        )
        if not col:
            raise NotFoundError("Collection not found.")
        allowed_video_ids = [item.video_id for item in col.items]
        if not allowed_video_ids:
            return {"query": q, "videos": [], "chunks": [], "summaries": [], "notes": [], "answers": []}

    user_videos = db.query(Video).filter(Video.user_id == current_user.id).all()
    video_map = {v.id: v for v in user_videos}
    q_low = q.lower().strip()

    matched_videos = []
    if source_type in ("all", "videos"):
        for v in user_videos:
            if allowed_video_ids is not None and v.id not in allowed_video_ids:
                continue
            if q_low in v.title.lower() or q_low in v.channel_name.lower() or any(q_low in t.lower() for t in (v.tags or [])):
                matched_videos.append(
                    {
                        "id": v.id,
                        "title": v.title,
                        "channel_name": v.channel_name,
                        "thumbnail_url": v.thumbnail_url,
                        "status": v.status,
                    }
                )

    matched_chunks = []
    if source_type in ("all", "chunks"):
        hits = hybrid_retrieve(
            db=db,
            user_id=current_user.id,
            queries=[q],
            video_ids=allowed_video_ids,
            top_k=10,
            similarity_threshold=0.08,
        )
        for h in hits:
            v = video_map.get(h["video_id"])
            if not v:
                continue
            matched_chunks.append(
                {
                    "chunk_id": h["chunk_id"],
                    "video_id": v.id,
                    "video_title": v.title,
                    "start_time": h["start_time"],
                    "excerpt": h["compressed_text"][:280],
                    "relevance_score": h["relevance_score"],
                    "youtube_url": build_youtube_timestamp_url(v.youtube_video_id, h["start_time"]),
                }
            )

    matched_summaries = []
    if source_type in ("all", "summaries"):
        summaries = (
            db.query(SavedSummary)
            .filter(SavedSummary.user_id == current_user.id, SavedSummary.content.ilike(f"%{q}%"))
            .limit(10)
            .all()
        )
        matched_summaries = [
            {"id": s.id, "video_id": s.video_id, "title": s.title, "summary_type": s.summary_type, "excerpt": s.content[:240]}
            for s in summaries
        ]

    matched_notes = []
    if source_type in ("all", "notes"):
        notes = (
            db.query(SavedNote)
            .filter(SavedNote.user_id == current_user.id, (SavedNote.content.ilike(f"%{q}%") | SavedNote.title.ilike(f"%{q}%")))
            .limit(10)
            .all()
        )
        matched_notes = [
            {"id": n.id, "video_id": n.video_id, "title": n.title, "note_type": n.note_type, "excerpt": n.content[:240]}
            for n in notes
        ]

    matched_answers = []
    if source_type in ("all", "answers"):
        answers = (
            db.query(SavedAnswer)
            .filter(SavedAnswer.user_id == current_user.id, (SavedAnswer.question.ilike(f"%{q}%") | SavedAnswer.answer.ilike(f"%{q}%")))
            .limit(10)
            .all()
        )
        matched_answers = [
            {"id": a.id, "question": a.question, "excerpt": a.answer[:240], "video_id": a.video_id}
            for a in answers
        ]

    return {
        "query": q,
        "videos": matched_videos,
        "chunks": matched_chunks,
        "summaries": matched_summaries,
        "notes": matched_notes,
        "answers": matched_answers,
    }


@router.post("/collections")
def create_collection(
    payload: CollectionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    col = Collection(
        user_id=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        color=payload.color,
    )
    db.add(col)
    db.commit()
    db.refresh(col)
    return {
        "id": col.id,
        "name": col.name,
        "description": col.description,
        "color": col.color,
        "video_ids": [],
        "created_at": col.created_at.isoformat(),
    }


@router.get("/collections")
def list_collections(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list:
    cols = db.query(Collection).filter(Collection.user_id == current_user.id).order_by(Collection.created_at.desc()).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "description": c.description,
            "color": c.color,
            "video_ids": [i.video_id for i in c.items],
            "created_at": c.created_at.isoformat(),
        }
        for c in cols
    ]


@router.post("/collections/{collection_id}/videos")
def add_video_to_collection(
    collection_id: str,
    payload: CollectionAddVideoRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    col = db.query(Collection).filter(Collection.id == collection_id, Collection.user_id == current_user.id).first()
    if not col:
        raise NotFoundError("Collection not found.")
    video = db.query(Video).filter(Video.id == payload.video_id, Video.user_id == current_user.id).first()
    if not video:
        raise NotFoundError("Video not found.")
    exists = (
        db.query(CollectionVideo)
        .filter(CollectionVideo.collection_id == col.id, CollectionVideo.video_id == video.id)
        .first()
    )
    if not exists:
        db.add(CollectionVideo(collection_id=col.id, video_id=video.id))
        db.commit()
    return {"message": "Video added to collection."}


@router.delete("/collections/{collection_id}")
def delete_collection(
    collection_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    col = db.query(Collection).filter(Collection.id == collection_id, Collection.user_id == current_user.id).first()
    if not col:
        raise NotFoundError("Collection not found.")
    db.delete(col)
    db.commit()
    return {"message": "Collection deleted."}


@router.get("/saved/overview")
def get_saved_knowledge(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    summaries = (
        db.query(SavedSummary)
        .filter(SavedSummary.user_id == current_user.id)
        .order_by(SavedSummary.updated_at.desc())
        .limit(50)
        .all()
    )
    notes = (
        db.query(SavedNote)
        .filter(SavedNote.user_id == current_user.id)
        .order_by(SavedNote.updated_at.desc())
        .limit(50)
        .all()
    )
    answers = (
        db.query(SavedAnswer)
        .filter(SavedAnswer.user_id == current_user.id)
        .order_by(SavedAnswer.updated_at.desc())
        .limit(50)
        .all()
    )
    return {
        "summaries": [
            {
                "id": s.id,
                "video_id": s.video_id,
                "title": s.title,
                "summary_type": s.summary_type,
                "content": s.content,
                "created_at": s.created_at.isoformat(),
            }
            for s in summaries
        ],
        "notes": [
            {
                "id": n.id,
                "video_id": n.video_id,
                "title": n.title,
                "content": n.content,
                "note_type": n.note_type,
                "tags": n.tags,
                "created_at": n.created_at.isoformat(),
            }
            for n in notes
        ],
        "answers": [
            {
                "id": a.id,
                "video_id": a.video_id,
                "question": a.question,
                "answer": a.answer,
                "citations": a.citations,
                "tags": a.tags,
                "created_at": a.created_at.isoformat(),
            }
            for a in answers
        ],
    }


@router.post("/saved/answers")
def save_answer(
    payload: SaveAnswerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    item = SavedAnswer(
        user_id=current_user.id,
        video_id=payload.video_id,
        question=payload.question,
        answer=payload.answer,
        citations=payload.citations,
        tags=payload.tags,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"id": item.id, "message": "Answer saved to knowledge library."}


@router.patch("/saved/notes/{note_id}")
def update_note(
    note_id: str,
    payload: NoteUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    note = db.query(SavedNote).filter(SavedNote.id == note_id, SavedNote.user_id == current_user.id).first()
    if not note:
        raise NotFoundError("Note not found.")
    if payload.title is not None:
        note.title = payload.title
    if payload.content is not None:
        note.content = payload.content
    if payload.tags is not None:
        note.tags = payload.tags
    db.commit()
    db.refresh(note)
    return {"id": note.id, "title": note.title, "content": note.content, "tags": note.tags}


@router.delete("/saved/notes/{note_id}")
def delete_note(
    note_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    note = db.query(SavedNote).filter(SavedNote.id == note_id, SavedNote.user_id == current_user.id).first()
    if not note:
        raise NotFoundError("Note not found.")
    db.delete(note)
    db.commit()
    return {"message": "Note deleted."}


@router.delete("/saved/answers/{answer_id}")
def delete_answer(
    answer_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    ans = db.query(SavedAnswer).filter(SavedAnswer.id == answer_id, SavedAnswer.user_id == current_user.id).first()
    if not ans:
        raise NotFoundError("Saved answer not found.")
    db.delete(ans)
    db.commit()
    return {"message": "Saved answer deleted."}
