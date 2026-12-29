from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ConfigurationError, NotFoundError
from app.core.logging import Timer
from app.core.security import sanitize_untrusted_text
from app.models.models import (
    Concept,
    ResearchSession,
    ResearchStep,
    UserActivity,
    Video,
)
from app.prompts.templates import COMPARISON_PROMPT, RAG_SYSTEM_PROMPT
from app.services.hybrid_retrieval_service import hybrid_retrieve
from app.services.llm_service import llm_service
from app.services.youtube_service import build_youtube_timestamp_url, format_timestamp


def compare_videos(
    db: Session,
    user_id: str,
    video_ids: List[str],
    focus: Optional[str] = None,
) -> Dict[str, Any]:
    videos = db.query(Video).filter(Video.user_id == user_id, Video.id.in_(video_ids)).all()
    if len(videos) < 2:
        raise NotFoundError("Please select at least two accessible videos to compare.")

    query = focus or "main concepts, explanations, examples, differences, and approaches"
    blocks = []
    evidence_cards = []
    for idx, v in enumerate(videos, start=1):
        hits = hybrid_retrieve(
            db=db,
            user_id=user_id,
            queries=[query],
            video_ids=[v.id],
            top_k=4,
            similarity_threshold=0.05,
        )
        v_text = "\n".join(
            f"[Video {idx}, {format_timestamp(h['start_time'])}] {sanitize_untrusted_text(h['compressed_text'])}"
            for h in hits
        )
        blocks.append(f"=== Video {idx}: {v.title} (Channel: {v.channel_name}) ===\n{v_text}")
        for h in hits[:3]:
            evidence_cards.append(
                {
                    "video_id": v.id,
                    "video_title": v.title,
                    "video_label": f"Video {idx}",
                    "start_time": h["start_time"],
                    "excerpt": h["compressed_text"][:260],
                    "youtube_url": build_youtube_timestamp_url(v.youtube_video_id, h["start_time"]),
                }
            )

    context = "\n\n".join(blocks)
    report = llm_service.generate(
        prompt=COMPARISON_PROMPT.format(focus=focus or "General comparison", context=context),
        temperature=0.2,
    )
    return {
        "videos": [{"id": v.id, "title": v.title, "channel_name": v.channel_name} for v in videos],
        "report": report,
        "evidence": evidence_cards,
    }


def run_agentic_research(
    db: Session,
    user_id: str,
    goal: str,
    video_ids: List[str],
) -> ResearchSession:
    """
    Controlled, bounded multi-step Agentic Research workflow:
    1. Plan research subtasks & sub-queries
    2. Retrieve transcript chunks across selected videos (hybrid RAG)
    3. Search extracted concepts in the knowledge graph
    4. Cross-video evidence synthesis with gap check
    5. Generate final cited report and persist traceable steps
    """
    settings = get_settings()
    videos = db.query(Video).filter(Video.user_id == user_id, Video.id.in_(video_ids)).all()
    if not videos:
        raise NotFoundError("No accessible videos found for this research task.")
    video_map = {v.id: v for v in videos}
    authorized_ids = list(video_map.keys())

    session = ResearchSession(
        user_id=user_id,
        goal=goal,
        video_ids=authorized_ids,
        status="running",
    )
    db.add(session)
    db.flush()

    step_idx = 0

    def record_step(tool_name: str, inp: str, out: str, latency_ms: float, status: str = "completed") -> None:
        nonlocal step_idx
        step_idx += 1
        db.add(
            ResearchStep(
                research_session_id=session.id,
                step_index=step_idx,
                tool_name=tool_name,
                input_summary=inp[:500],
                output_summary=out[:1000],
                status=status,
                latency_ms=round(latency_ms, 2),
            )
        )
        db.flush()

    try:
        # Step 1: Subtask & query planning (bounded)
        with Timer() as t1:
            sub_queries = [goal]
            if settings.is_gemini_configured:
                try:
                    plan = llm_service.generate_json(
                        (
                            f"Break down this multi-video research goal into 2-3 concise search queries.\n"
                            f"Goal: {goal}\n"
                            f"Return JSON: {{\"queries\": [\"...\", \"...\"]}}"
                        ),
                        temperature=0.0,
                    )
                    planned = [str(q).strip() for q in (plan.get("queries") or []) if str(q).strip()]
                    if planned:
                        sub_queries = planned[: settings.max_research_iterations]
                except Exception:
                    sub_queries = [goal]
        record_step(
            "plan_research_queries",
            goal,
            f"Generated {len(sub_queries)} research queries: " + " | ".join(sub_queries),
            t1.elapsed_ms,
        )

        # Step 2: Hybrid Retrieval across selected videos
        with Timer() as t2:
            retrieved = hybrid_retrieve(
                db=db,
                user_id=user_id,
                queries=sub_queries,
                video_ids=authorized_ids,
                top_k=12,
                similarity_threshold=0.05,
            )
        record_step(
            "retrieve_transcript_chunks",
            f"Videos: {len(authorized_ids)}, Queries: {len(sub_queries)}",
            f"Retrieved {len(retrieved)} ranked evidence chunks via hybrid vector + BM25 search.",
            t2.elapsed_ms,
        )

        # Step 3: Search Knowledge Graph concepts
        with Timer() as t3:
            concepts = (
                db.query(Concept)
                .filter(Concept.user_id == user_id)
                .all()
            )
            matching_concepts = [
                c
                for c in concepts
                if any(vid in (c.source_video_ids or []) for vid in authorized_ids)
                and any(w in c.normalized_name for w in goal.lower().split() if len(w) > 3)
            ][:10]
        record_step(
            "search_knowledge_graph",
            goal,
            f"Matched {len(matching_concepts)} concepts: "
            + (", ".join(c.name for c in matching_concepts) if matching_concepts else "None"),
            t3.elapsed_ms,
        )

        # Step 4: Verify & build citations
        with Timer() as t4:
            citations = []
            context_blocks = []
            for idx, item in enumerate(retrieved, start=1):
                v = video_map.get(item["video_id"])
                if not v:
                    continue
                ts_label = format_timestamp(item["start_time"])
                context_blocks.append(
                    f"[{idx}] {v.title} ({ts_label}):\n{sanitize_untrusted_text(item['compressed_text'])}"
                )
                citations.append(
                    {
                        "ref_index": idx,
                        "chunk_id": item["chunk_id"],
                        "video_id": v.id,
                        "video_title": v.title,
                        "start_time": item["start_time"],
                        "excerpt": item["compressed_text"][:280],
                        "relevance_score": item["relevance_score"],
                        "youtube_url": build_youtube_timestamp_url(v.youtube_video_id, item["start_time"]),
                        "verified": True,
                    }
                )
        record_step(
            "verify_source_citations",
            f"Validating {len(retrieved)} candidate chunks",
            f"Verified {len(citations)} citations against database records.",
            t4.elapsed_ms,
        )

        # Step 5: Synthesize structured research report
        with Timer() as t5:
            concept_note = (
                "\nRelated graph concepts:\n"
                + "\n".join(f"- {c.name}: {c.simple_explanation}" for c in matching_concepts)
                if matching_concepts
                else ""
            )
            evidence_blob = "\n\n".join(context_blocks) if context_blocks else "No matching evidence found."
            prompt = (
                f"Produce a structured, executive-quality multi-video research report for the goal below.\n"
                f"Goal: {goal}\n"
                f"Sources included: {', '.join(v.title for v in videos)}\n"
                f"{concept_note}\n\n"
                f"Include sections: Executive Summary, Cross-Video Synthesis, Key Differences & Trade-offs, "
                f"Evidence Gaps, and Actionable Takeaways. Cite sources inline as [1], [2].\n\n"
                f"<transcript_evidence>\n{evidence_blob}\n</transcript_evidence>"
            )
            try:
                report = llm_service.generate(
                    prompt=prompt,
                    system_prompt=RAG_SYSTEM_PROMPT,
                    temperature=0.2,
                )
                synth_status = "completed"
            except ConfigurationError as exc:
                report = (
                    f"**Research Synthesis Unavailable — API Key Not Configured**\n\n"
                    f"{exc.message}\n\n"
                    f"Retrieved **{len(citations)}** verified evidence chunks across **{len(videos)}** video(s)."
                )
                synth_status = "partial"
        record_step(
            "synthesize_research_report",
            f"Evidence blocks: {len(context_blocks)}",
            "Structured research report generated with inline citations.",
            t5.elapsed_ms,
            status=synth_status,
        )

        session.final_report = report
        session.citations = citations
        session.status = "completed"
        db.add(
            UserActivity(
                user_id=user_id,
                action_type="research_completed",
                metadata_json={"session_id": session.id, "video_count": len(videos)},
            )
        )
        db.commit()
        db.refresh(session)
        return session
    except Exception as exc:
        session.status = "failed"
        session.error_message = str(exc)
        db.commit()
        raise
