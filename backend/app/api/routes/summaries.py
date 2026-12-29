from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.models.models import SavedSummary, User
from app.schemas.schemas import SummaryRequest, SummaryResponse
from app.services.summary_service import generate_summary

router = APIRouter(prefix="/videos", tags=["Summaries"])


@router.post("/{video_id}/summarize", response_model=SummaryResponse)
def summarize_video(
    video_id: str,
    payload: SummaryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SummaryResponse:
    summary = generate_summary(
        db=db,
        user_id=current_user.id,
        video_id=video_id,
        summary_type=payload.summary_type,
        force_regenerate=payload.force_regenerate,
    )
    return SummaryResponse.model_validate(summary)


@router.get("/{video_id}/summary", response_model=List[SummaryResponse])
def get_video_summaries(
    video_id: str,
    summary_type: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[SummaryResponse]:
    q = db.query(SavedSummary).filter(
        SavedSummary.user_id == current_user.id,
        SavedSummary.video_id == video_id,
    )
    if summary_type:
        q = q.filter(SavedSummary.summary_type == summary_type)
    summaries = q.order_by(SavedSummary.updated_at.desc()).all()
    return [SummaryResponse.model_validate(s) for s in summaries]
