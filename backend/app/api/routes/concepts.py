from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.models.models import Concept, ConceptRelationship, User, Video
from app.schemas.schemas import ConceptEdgeResponse, ConceptResponse, KnowledgeGraphResponse
from app.services.knowledge_graph_service import extract_concepts_for_video

router = APIRouter(prefix="/concepts", tags=["Knowledge Graph"])


@router.get("/graph", response_model=KnowledgeGraphResponse)
def get_knowledge_graph(
    video_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> KnowledgeGraphResponse:
    nodes = db.query(Concept).filter(Concept.user_id == current_user.id).all()
    if video_id:
        nodes = [n for n in nodes if video_id in (n.source_video_ids or []) or n.video_id == video_id]
    node_ids = {n.id for n in nodes}
    edges = db.query(ConceptRelationship).filter(ConceptRelationship.user_id == current_user.id).all()
    filtered_edges = [
        e for e in edges if e.source_concept_id in node_ids and e.target_concept_id in node_ids
    ]
    return KnowledgeGraphResponse(
        nodes=[ConceptResponse.model_validate(n) for n in nodes],
        edges=[ConceptEdgeResponse.model_validate(e) for e in filtered_edges],
    )


@router.post("/extract-all")
def extract_all_video_concepts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    videos = (
        db.query(Video)
        .filter(Video.user_id == current_user.id, Video.status == "completed")
        .order_by(Video.created_at.desc())
        .all()
    )
    if not videos:
        return {"videos_processed": 0, "nodes_created_or_updated": 0, "edges_created": 0}
    total_nodes = 0
    total_edges = 0
    processed = 0
    for v in videos:
        try:
            res = extract_concepts_for_video(db=db, user_id=current_user.id, video_id=v.id)
            total_nodes += len(res["nodes"])
            total_edges += len(res["edges"])
            processed += 1
        except Exception:
            continue
    return {
        "videos_processed": processed,
        "nodes_created_or_updated": total_nodes,
        "edges_created": total_edges,
    }


@router.post("/extract/{video_id}")
def extract_video_concepts(
    video_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    result = extract_concepts_for_video(db=db, user_id=current_user.id, video_id=video_id)
    return {
        "nodes_created_or_updated": len(result["nodes"]),
        "edges_created": len(result["edges"]),
    }


@router.get("", response_model=List[ConceptResponse])
def list_concepts(
    q: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ConceptResponse]:
    query = db.query(Concept).filter(Concept.user_id == current_user.id)
    if q and q.strip():
        query = query.filter(Concept.name.ilike(f"%{q.strip()}%"))
    return [ConceptResponse.model_validate(c) for c in query.order_by(Concept.importance.desc()).all()]


@router.get("/{concept_id}", response_model=ConceptResponse)
def get_concept(
    concept_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConceptResponse:
    c = db.query(Concept).filter(Concept.id == concept_id, Concept.user_id == current_user.id).first()
    if not c:
        raise NotFoundError("Concept not found.")
    return ConceptResponse.model_validate(c)
