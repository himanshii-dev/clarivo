from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.models.models import ResearchSession, User
from app.schemas.schemas import CompareRequest, ResearchSessionResponse, ResearchStartRequest
from app.services.research_agent_service import compare_videos, run_agentic_research

router = APIRouter(tags=["Research & Comparison"])


@router.post("/research/start", response_model=ResearchSessionResponse)
def start_research(
    payload: ResearchStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResearchSessionResponse:
    session = run_agentic_research(
        db=db,
        user_id=current_user.id,
        goal=payload.goal,
        video_ids=payload.video_ids,
    )
    return ResearchSessionResponse.model_validate(session)


@router.get("/research", response_model=List[ResearchSessionResponse])
def list_research(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ResearchSessionResponse]:
    sessions = (
        db.query(ResearchSession)
        .filter(ResearchSession.user_id == current_user.id)
        .order_by(ResearchSession.created_at.desc())
        .limit(30)
        .all()
    )
    return [ResearchSessionResponse.model_validate(s) for s in sessions]


@router.get("/research/{research_id}", response_model=ResearchSessionResponse)
def get_research(
    research_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ResearchSessionResponse:
    session = (
        db.query(ResearchSession)
        .filter(ResearchSession.id == research_id, ResearchSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise NotFoundError("Research session not found.")
    return ResearchSessionResponse.model_validate(session)


@router.post("/compare")
def compare(
    payload: CompareRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return compare_videos(
        db=db,
        user_id=current_user.id,
        video_ids=payload.video_ids,
        focus=payload.focus,
    )
