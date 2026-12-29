from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import ClarivoException, NotFoundError
from app.database.session import get_db
from app.models.models import ChatMessage, ChatSession, User
from app.schemas.schemas import (
    ChatAskRequest,
    ChatAskResponse,
    ChatMessageResponse,
    ChatSessionRenameRequest,
    ChatSessionResponse,
)
from app.services.rag_service import ask_rag

router = APIRouter(prefix="/chat", tags=["Chat & RAG"])


@router.post("/ask", response_model=ChatAskResponse)
def chat_ask(
    payload: ChatAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatAskResponse:
    target_ids = list(payload.video_ids)
    if payload.video_id and payload.video_id not in target_ids:
        target_ids.insert(0, payload.video_id)
    if not target_ids:
        raise ClarivoException("Please select at least one video to ask questions about.")

    try:
        result = ask_rag(
            db=db,
            user_id=current_user.id,
            question=payload.question,
            video_ids=target_ids,
            session_id=payload.session_id,
            current_timestamp=payload.current_timestamp,
            selected_text=payload.selected_text,
            top_k=payload.top_k,
            similarity_threshold=payload.similarity_threshold,
            mode=payload.mode,
        )
    except ValueError as exc:
        raise NotFoundError(str(exc))

    return ChatAskResponse(
        session_id=result["session_id"],
        message=ChatMessageResponse.model_validate(result["message"]),
        citations=result["citations"],
        follow_ups=result["follow_ups"],
        rewritten_query=result["rewritten_query"],
        evidence_status=result["evidence_status"],
        retrieval_meta=result["retrieval_meta"],
    )


@router.get("/sessions", response_model=List[ChatSessionResponse])
def list_sessions(
    video_id: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ChatSessionResponse]:
    q = db.query(ChatSession).filter(ChatSession.user_id == current_user.id)
    if video_id:
        q = q.filter(ChatSession.video_id == video_id)
    sessions = q.order_by(ChatSession.updated_at.desc()).limit(limit).all()
    return [ChatSessionResponse.model_validate(s) for s in sessions]


@router.get("/sessions/{session_id}", response_model=ChatSessionResponse)
def get_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatSessionResponse:
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise NotFoundError("Chat session not found.")
    return ChatSessionResponse.model_validate(session)


@router.patch("/sessions/{session_id}", response_model=ChatSessionResponse)
def rename_session(
    session_id: str,
    payload: ChatSessionRenameRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatSessionResponse:
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise NotFoundError("Chat session not found.")
    session.title = payload.title.strip()
    db.commit()
    db.refresh(session)
    return ChatSessionResponse.model_validate(session)


@router.delete("/sessions/{session_id}")
def delete_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise NotFoundError("Chat session not found.")
    db.delete(session)
    db.commit()
    return {"message": "Chat session deleted."}


@router.delete("/sessions/{session_id}/messages")
def clear_session_messages(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise NotFoundError("Chat session not found.")
    db.query(ChatMessage).filter(ChatMessage.session_id == session.id).delete()
    db.commit()
    return {"message": "Conversation cleared."}
