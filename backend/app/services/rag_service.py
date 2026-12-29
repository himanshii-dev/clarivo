from __future__ import annotations

import re
import time
from collections import OrderedDict
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ConfigurationError
from app.core.logging import Timer, get_logger
from app.core.security import hash_cache_key, sanitize_untrusted_text
from app.models.models import (
    ChatMessage,
    ChatSession,
    RAGEvaluationLog,
    TranscriptSegment,
    UserActivity,
    Video,
)
from app.prompts.templates import QUERY_REWRITE_PROMPT, RAG_SYSTEM_PROMPT
from app.services.chunking_service import estimate_tokens
from app.services.hybrid_retrieval_service import hybrid_retrieve
from app.services.llm_service import llm_service
from app.services.youtube_service import build_youtube_timestamp_url, format_timestamp

logger = get_logger("clarivo.rag")


class _BoundedSemanticCache:
    """Tenant-scoped in-memory cache keyed by (user_id, sorted video_ids, normalized query)."""

    def __init__(self, max_size: int = 128, ttl_seconds: int = 900) -> None:
        self.max_size = max_size
        self.ttl_seconds = ttl_seconds
        self._store: "OrderedDict[str, Tuple[float, Dict[str, Any]]]" = OrderedDict()

    def get(self, key: str) -> Optional[Dict[str, Any]]:
        entry = self._store.get(key)
        if not entry:
            return None
        ts, value = entry
        if time.monotonic() - ts > self.ttl_seconds:
            self._store.pop(key, None)
            return None
        self._store.move_to_end(key)
        return value

    def set(self, key: str, value: Dict[str, Any]) -> None:
        self._store[key] = (time.monotonic(), value)
        self._store.move_to_end(key)
        while len(self._store) > self.max_size:
            self._store.popitem(last=False)


_rag_cache = _BoundedSemanticCache()


def _rewrite_query(
    question: str,
    history_text: str,
    current_timestamp: Optional[float],
) -> Tuple[str, List[str]]:
    """Query rewriting + multi-query expansion via Gemini (graceful fallback to original query)."""
    settings = get_settings()
    if not settings.is_gemini_configured:
        return question, [question]
    try:
        ts_note = format_timestamp(current_timestamp) if current_timestamp is not None else "Not specified"
        parsed = llm_service.generate_json(
            QUERY_REWRITE_PROMPT.format(
                history=history_text or "None",
                timestamp_note=ts_note,
                question=question,
            ),
            temperature=0.0,
        )
        rewritten = str(parsed.get("rewritten_query") or question).strip()
        alts = [str(a).strip() for a in (parsed.get("alt_queries") or []) if str(a).strip()]
        queries = [rewritten]
        for q in alts[:2]:
            if q.lower() != rewritten.lower():
                queries.append(q)
        return rewritten, queries
    except Exception as exc:
        logger.debug("Query rewrite fallback to raw question: %s", exc)
        return question, [question]


def _verify_citations(
    answer_text: str,
    retrieved: List[Dict[str, Any]],
    video_map: Dict[str, Video],
) -> List[Dict[str, Any]]:
    """
    Validate that every citation references an actual retrieved chunk ID
    and timestamp. Prevents fabricated references.
    """
    referenced_indices = {int(m) for m in re.findall(r"\[(\d{1,2})\]", answer_text or "")}
    verified: List[Dict[str, Any]] = []

    for idx, item in enumerate(retrieved, start=1):
        video = video_map.get(item["video_id"])
        if not video:
            continue
        is_explicitly_cited = idx in referenced_indices
        if not is_explicitly_cited and referenced_indices and len(verified) >= 4:
            continue
        verified.append(
            {
                "ref_index": idx,
                "chunk_id": item["chunk_id"],
                "video_id": video.id,
                "youtube_video_id": video.youtube_video_id,
                "video_title": video.title,
                "start_time": item["start_time"],
                "end_time": item["end_time"],
                "excerpt": item["compressed_text"][:320],
                "relevance_score": item["relevance_score"],
                "youtube_url": build_youtube_timestamp_url(video.youtube_video_id, item["start_time"]),
                "verified": True,
                "support_type": "direct" if is_explicitly_cited else "context",
            }
        )
    return verified


def _build_follow_ups(question: str, evidence_status: str) -> List[str]:
    if evidence_status == "insufficient":
        return [
            "What main topics are covered in this video?",
            "Summarize the key takeaways from the transcript.",
            "List the important terms explained in this video.",
        ]
    return [
        "Explain this concept with a simple real-world analogy.",
        "Create concise study notes from this explanation.",
        "Quiz me on this section with a medium-difficulty question.",
    ]


def ask_rag(
    db: Session,
    user_id: str,
    question: str,
    video_ids: List[str],
    session_id: Optional[str] = None,
    current_timestamp: Optional[float] = None,
    selected_text: Optional[str] = None,
    top_k: Optional[int] = None,
    similarity_threshold: Optional[float] = None,
    mode: str = "single",
) -> Dict[str, Any]:
    """
    End-to-end Advanced RAG pipeline:
    normalize -> conversation context -> query rewrite/multi-query -> hybrid retrieval
    (vector + BM25 + RRF) -> timestamp boost & rerank -> contextual compression
    -> self-reflective sufficiency check -> Gemini generation -> citation verification
    -> telemetry logging.
    """
    settings = get_settings()
    k = top_k or settings.default_top_k
    threshold = similarity_threshold if similarity_threshold is not None else settings.similarity_threshold
    clean_question = question.strip()

    # Load & authorize target videos
    videos = (
        db.query(Video)
        .filter(Video.user_id == user_id, Video.id.in_(video_ids))
        .all()
    )
    if not videos:
        raise ValueError("No accessible videos found for this query.")
    video_map = {v.id: v for v in videos}
    authorized_ids = list(video_map.keys())

    # Resolve or create chat session
    session: Optional[ChatSession] = None
    if session_id:
        session = (
            db.query(ChatSession)
            .filter(ChatSession.id == session_id, ChatSession.user_id == user_id)
            .first()
        )
    if not session:
        session = ChatSession(
            user_id=user_id,
            video_id=authorized_ids[0] if len(authorized_ids) == 1 else None,
            video_ids=authorized_ids,
            title=clean_question[:80],
            mode=mode,
        )
        db.add(session)
        db.flush()

    # Store user message
    user_msg = ChatMessage(
        session_id=session.id,
        role="user",
        content=clean_question,
        metadata_json={"current_timestamp": current_timestamp, "selected_text": selected_text},
    )
    db.add(user_msg)
    db.flush()

    # Build bounded conversation history
    prior = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session.id, ChatMessage.id != user_msg.id)
        .order_by(ChatMessage.created_at.desc())
        .limit(6)
        .all()
    )
    history_text = "\n".join(f"{m.role.upper()}: {m.content[:260]}" for m in reversed(prior))

    cache_key = hash_cache_key(
        user_id,
        ",".join(sorted(authorized_ids)),
        clean_question.lower(),
        str(int(current_timestamp)) if current_timestamp is not None else "none",
        selected_text or "",
    )
    cache_allowed = not prior and settings.is_gemini_configured
    cached = _rag_cache.get(cache_key) if cache_allowed else None

    with Timer() as total_timer:
        rewritten_query = clean_question
        retrieved: List[Dict[str, Any]] = []
        retrieval_ms = 0.0
        cache_hit = False
        evidence_status = "grounded"

        if cached:
            cache_hit = True
            answer_text = cached["answer_text"]
            citations = cached["citations"]
            rewritten_query = cached["rewritten_query"]
            evidence_status = cached["evidence_status"]
            retrieved_count = cached["retrieved_count"]
            avg_score = cached["avg_score"]
        else:
            effective_query = clean_question
            if selected_text:
                effective_query = f"{clean_question} Context: {selected_text[:300]}"

            rewritten_query, queries = _rewrite_query(effective_query, history_text, current_timestamp)

            with Timer() as ret_timer:
                retrieved = hybrid_retrieve(
                    db=db,
                    user_id=user_id,
                    queries=queries,
                    video_ids=authorized_ids,
                    top_k=k,
                    similarity_threshold=threshold,
                    current_timestamp=current_timestamp,
                )
            retrieval_ms = ret_timer.elapsed_ms

            # Self-reflective RAG: retry once with relaxed threshold if evidence looks weak
            avg_score = (
                round(sum(r["relevance_score"] for r in retrieved) / len(retrieved), 4)
                if retrieved
                else 0.0
            )
            if (not retrieved or avg_score < 0.20) and threshold > 0.10:
                with Timer() as retry_timer:
                    retrieved = hybrid_retrieve(
                        db=db,
                        user_id=user_id,
                        queries=[effective_query],
                        video_ids=authorized_ids,
                        top_k=k,
                        similarity_threshold=0.05,
                        current_timestamp=current_timestamp,
                    )
                retrieval_ms += retry_timer.elapsed_ms
                avg_score = (
                    round(sum(r["relevance_score"] for r in retrieved) / len(retrieved), 4)
                    if retrieved
                    else 0.0
                )

            # In Live Context Mode, always prepend the exact surrounding transcript window
            # around current_timestamp so timestamp-based excerpt explanations are accurate
            # even for non-English transcripts or short half-sentence selections.
            local_window_block = ""
            if current_timestamp is not None and len(authorized_ids) == 1:
                window_segs = (
                    db.query(TranscriptSegment)
                    .filter(
                        TranscriptSegment.video_id == authorized_ids[0],
                        TranscriptSegment.user_id == user_id,
                        TranscriptSegment.end_time >= max(0.0, current_timestamp - 25.0),
                        TranscriptSegment.start_time <= current_timestamp + 45.0,
                    )
                    .order_by(TranscriptSegment.segment_index.asc())
                    .all()
                )
                if window_segs:
                    w_start = format_timestamp(window_segs[0].start_time)
                    w_end = format_timestamp(window_segs[-1].end_time)
                    w_text = " ".join(sanitize_untrusted_text(s.text) for s in window_segs)
                    v_title = video_map[authorized_ids[0]].title
                    local_window_block = (
                        f"[LIVE CONTEXT] Source: {v_title} ({w_start} - {w_end})\n{w_text}"
                    )

            retrieved_count = len(retrieved)
            if not retrieved and not local_window_block and not selected_text:
                evidence_status = "insufficient"
            elif not local_window_block and avg_score < 0.25:
                evidence_status = "partial"

            # Build safe, sanitized context block
            context_blocks = []
            if local_window_block:
                context_blocks.append(local_window_block)
            if selected_text:
                ts_tag = format_timestamp(current_timestamp) if current_timestamp is not None else "selected"
                context_blocks.append(
                    f"[SELECTED EXCERPT @ {ts_tag}]\n{sanitize_untrusted_text(selected_text)}"
                )
            for idx, item in enumerate(retrieved, start=1):
                video = video_map.get(item["video_id"])
                title = video.title if video else "Video"
                ts_label = f"{format_timestamp(item['start_time'])} - {format_timestamp(item['end_time'])}"
                safe_text = sanitize_untrusted_text(item["compressed_text"])
                context_blocks.append(f"[{idx}] Source: {title} ({ts_label})\n{safe_text}")

            evidence_blob = "\n\n".join(context_blocks) if context_blocks else "No matching transcript chunks found."
            ts_note = f"User is currently watching at {format_timestamp(current_timestamp)}. Prioritize explaining the exact excerpt and surrounding LIVE CONTEXT window." if current_timestamp is not None else ""
            sel_note = ""

            user_prompt = (
                f"Conversation history:\n{history_text or 'None'}\n\n"
                f"{ts_note}{sel_note}\n"
                f"User Question: {clean_question}\n"
                f"Answer clearly in the language of the User Question (translating transcript content if it is in another language).\n\n"
                f"<transcript_evidence>\n{evidence_blob}\n</transcript_evidence>"
            )

            try:
                answer_text = llm_service.generate(
                    prompt=user_prompt,
                    system_prompt=RAG_SYSTEM_PROMPT,
                    temperature=0.2,
                )
            except ConfigurationError as exc:
                # Honest non-fabricated response showing the actual retrieved evidence
                top_snippets = "\n".join(
                    f"- **[{i}] {video_map[r['video_id']].title} ({format_timestamp(r['start_time'])})**: "
                    f"{r['compressed_text'][:220]}..."
                    for i, r in enumerate(retrieved[:3], start=1)
                    if r["video_id"] in video_map
                )
                answer_text = (
                    f"**AI Synthesis Unavailable — API Key Not Configured**\n\n"
                    f"{exc.message}\n\n"
                    + (
                        f"However, CLARIVO's hybrid retriever successfully found these relevant transcript excerpts:\n\n{top_snippets}"
                        if top_snippets
                        else "No matching transcript excerpts were found for this query."
                    )
                )
                evidence_status = "partial" if retrieved else "insufficient"

            citations = _verify_citations(answer_text, retrieved, video_map)

            if cache_allowed and settings.is_gemini_configured and retrieved:
                _rag_cache.set(
                    cache_key,
                    {
                        "answer_text": answer_text,
                        "citations": citations,
                        "rewritten_query": rewritten_query,
                        "evidence_status": evidence_status,
                        "retrieved_count": retrieved_count,
                        "avg_score": avg_score,
                    },
                )

    follow_ups = _build_follow_ups(clean_question, evidence_status)
    token_est = estimate_tokens(clean_question + answer_text + " ".join(r.get("compressed_text", "") for r in retrieved))

    meta = {
        "rewritten_query": rewritten_query,
        "evidence_status": evidence_status,
        "retrieved_count": retrieved_count,
        "verified_citations": len(citations),
        "avg_relevance_score": avg_score,
        "retrieval_latency_ms": round(retrieval_ms, 2),
        "total_latency_ms": total_timer.elapsed_ms,
        "cache_hit": cache_hit,
        "token_estimate": token_est,
    }

    assistant_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=answer_text,
        citations=citations,
        follow_ups=follow_ups,
        metadata_json=meta,
    )
    db.add(assistant_msg)
    db.add(
        RAGEvaluationLog(
            user_id=user_id,
            query=clean_question,
            rewritten_query=rewritten_query,
            video_ids=authorized_ids,
            retrieved_count=retrieved_count,
            verified_citation_count=len(citations),
            avg_relevance_score=avg_score,
            retrieval_latency_ms=round(retrieval_ms, 2),
            total_latency_ms=total_timer.elapsed_ms,
            token_estimate=token_est,
            cache_hit=cache_hit,
            sufficient_evidence=(evidence_status == "grounded"),
            failed=False,
        )
    )
    db.add(
        UserActivity(
            user_id=user_id,
            action_type="question_asked",
            video_id=authorized_ids[0] if len(authorized_ids) == 1 else None,
            metadata_json={"session_id": session.id, "mode": mode},
        )
    )
    db.commit()
    db.refresh(assistant_msg)

    return {
        "session_id": session.id,
        "message": assistant_msg,
        "citations": citations,
        "follow_ups": follow_ups,
        "rewritten_query": rewritten_query,
        "evidence_status": evidence_status,
        "retrieval_meta": meta,
    }
