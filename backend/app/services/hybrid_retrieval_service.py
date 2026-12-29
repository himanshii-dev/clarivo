from __future__ import annotations

import math
import re
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.models.models import TranscriptChunk
from app.services.vector_store_service import vector_store

logger = get_logger("clarivo.retrieval")

_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "he",
    "in", "is", "it", "its", "of", "on", "that", "the", "to", "was", "were", "will",
    "with", "what", "when", "where", "who", "why", "how", "did", "does", "do", "can",
    "could", "this", "these", "those", "about", "me", "my", "you", "your", "i",
}


def tokenize(text: str) -> List[str]:
    # Support both ASCII and Unicode scripts (e.g., Hindi/Devanagari) for BM25 keyword matching
    raw = re.findall(r"[^\W_]+", (text or "").lower(), flags=re.UNICODE)
    return [t for t in raw if len(t) > 1 and t not in _STOPWORDS]


def bm25_rank(
    query: str,
    chunks: List[TranscriptChunk],
    top_k: int = 12,
) -> List[Tuple[TranscriptChunk, float]]:
    """
    Keyword retrieval using rank-bm25 when installed, or a clean built-in TF-IDF
    scoring fallback if rank-bm25 is unavailable.
    """
    if not chunks:
        return []
    q_tokens = tokenize(query)
    if not q_tokens:
        return [(c, 0.0) for c in chunks[:top_k]]

    corpus_tokens = [tokenize(c.text) for c in chunks]
    try:
        from rank_bm25 import BM25Okapi

        bm25 = BM25Okapi(corpus_tokens)
        scores = bm25.get_scores(q_tokens)
        max_s = max(scores) if len(scores) > 0 and max(scores) > 0 else 1.0
        ranked = [(chunks[i], float(scores[i]) / float(max_s)) for i in range(len(chunks))]
    except Exception:
        # Built-in lightweight BM25-like IDF scoring fallback
        n_docs = len(corpus_tokens)
        df: Dict[str, int] = {}
        for doc in corpus_tokens:
            for tok in set(doc):
                df[tok] = df.get(tok, 0) + 1
        ranked = []
        raw_scores = []
        for idx, doc in enumerate(corpus_tokens):
            score = 0.0
            for qt in q_tokens:
                tf = doc.count(qt)
                if tf > 0:
                    idf = math.log(1.0 + (n_docs - df.get(qt, 0) + 0.5) / (df.get(qt, 0) + 0.5))
                    score += idf * (tf / (tf + 1.2))
            raw_scores.append(score)
        max_s = max(raw_scores) if raw_scores and max(raw_scores) > 0 else 1.0
        ranked = [(chunks[i], raw_scores[i] / max_s) for i in range(len(chunks))]

    ranked.sort(key=lambda pair: pair[1], reverse=True)
    return ranked[:top_k]


def reciprocal_rank_fusion(
    vector_hits: List[Dict[str, Any]],
    keyword_hits: List[Tuple[TranscriptChunk, float]],
    k: int = 60,
) -> Dict[str, float]:
    """Combine vector and BM25 rankings using Reciprocal Rank Fusion (RRF)."""
    scores: Dict[str, float] = {}
    for rank, hit in enumerate(vector_hits, start=1):
        cid = hit["chunk_id"]
        scores[cid] = scores.get(cid, 0.0) + (1.0 / (k + rank))
    for rank, (chunk, kw_score) in enumerate(keyword_hits, start=1):
        if kw_score > 0:
            cid = chunk.id
            scores[cid] = scores.get(cid, 0.0) + (1.0 / (k + rank))
    return scores


def rerank_and_compress(
    query: str,
    candidates: List[Dict[str, Any]],
    current_timestamp: Optional[float] = None,
    top_k: int = 8,
    similarity_threshold: float = 0.25,
) -> List[Dict[str, Any]]:
    """
    Lightweight cross-feature reranker combining:
    - Hybrid RRF / vector score
    - Query term coverage overlap
    - Optional live playback timestamp proximity boost (Live Context Mode)
    """
    q_tokens = set(tokenize(query))
    reranked = []
    for item in candidates:
        c_tokens = set(tokenize(item["text"]))
        overlap = (len(q_tokens & c_tokens) / max(1, len(q_tokens))) if q_tokens else 0.0

        time_boost = 0.0
        if current_timestamp is not None:
            mid = (item["start_time"] + item["end_time"]) / 2.0
            dist = abs(mid - current_timestamp)
            if dist <= 90:
                time_boost = 0.28 * (1.0 - dist / 90.0)
            elif dist <= 240:
                time_boost = 0.10 * (1.0 - (dist - 90.0) / 150.0)

        combined = (0.55 * float(item.get("hybrid_score", 0.0))) + (0.35 * overlap) + time_boost
        item["relevance_score"] = round(min(0.99, max(0.05, combined)), 4)
        reranked.append(item)

    reranked.sort(key=lambda x: x["relevance_score"], reverse=True)
    filtered = [r for r in reranked if r["relevance_score"] >= similarity_threshold]
    # Keep top candidates if threshold is overly strict so self-reflective RAG can inspect them
    result = filtered[:top_k] if filtered else reranked[: min(3, top_k)]
    return result


def contextual_compress(text: str, query: str, max_chars: int = 850) -> str:
    """Keep the most query-relevant sentences while preserving original wording."""
    if len(text) <= max_chars:
        return text
    sentences = re.split(r"(?<=[.!?])\s+", text)
    if len(sentences) <= 2:
        return text[:max_chars].strip()

    q_tokens = set(tokenize(query))
    scored = []
    for idx, sent in enumerate(sentences):
        s_tokens = set(tokenize(sent))
        overlap = len(q_tokens & s_tokens)
        scored.append((idx, overlap, sent))
    scored.sort(key=lambda x: (x[1], -x[0]), reverse=True)

    selected = []
    total = 0
    for idx, _, sent in scored:
        if total + len(sent) > max_chars and selected:
            break
        selected.append((idx, sent))
        total += len(sent) + 1
    selected.sort(key=lambda x: x[0])
    return " ".join(s for _, s in selected).strip()


def hybrid_retrieve(
    db: Session,
    user_id: str,
    queries: List[str],
    video_ids: Optional[List[str]] = None,
    top_k: int = 8,
    similarity_threshold: float = 0.25,
    current_timestamp: Optional[float] = None,
) -> List[Dict[str, Any]]:
    """
    Execute multi-query hybrid retrieval (ChromaDB vector similarity + BM25 keyword search)
    strictly scoped to `user_id` and optional `video_ids`.
    """
    chunk_q = db.query(TranscriptChunk).filter(TranscriptChunk.user_id == user_id)
    if video_ids:
        chunk_q = chunk_q.filter(TranscriptChunk.video_id.in_(video_ids))
    all_chunks = chunk_q.all()
    if not all_chunks:
        return []

    chunk_by_id = {c.id: c for c in all_chunks}
    aggregate_rrf: Dict[str, float] = {}
    vec_scores: Dict[str, float] = {}
    kw_scores: Dict[str, float] = {}

    for q in queries:
        v_hits = vector_store.similarity_search(
            query=q,
            user_id=user_id,
            video_ids=video_ids,
            top_k=max(top_k * 2, 12),
        )
        k_hits = bm25_rank(query=q, chunks=all_chunks, top_k=max(top_k * 2, 12))

        for hit in v_hits:
            cid = hit["chunk_id"]
            vec_scores[cid] = max(vec_scores.get(cid, 0.0), float(hit["score"]))
        for chunk, sc in k_hits:
            kw_scores[chunk.id] = max(kw_scores.get(chunk.id, 0.0), float(sc))

        rrf = reciprocal_rank_fusion(v_hits, k_hits)
        for cid, sc in rrf.items():
            aggregate_rrf[cid] = aggregate_rrf.get(cid, 0.0) + sc

    # Also ensure chunks near current playback time are considered in Live Context Mode
    if current_timestamp is not None:
        for c in all_chunks:
            if abs(((c.start_time + c.end_time) / 2.0) - current_timestamp) <= 120:
                aggregate_rrf[c.id] = aggregate_rrf.get(c.id, 0.0) + 0.02

    if not aggregate_rrf:
        return []

    max_rrf = max(aggregate_rrf.values()) or 1.0
    candidates: List[Dict[str, Any]] = []
    for cid, rrf_score in aggregate_rrf.items():
        chunk = chunk_by_id.get(cid)
        if not chunk:
            continue
        candidates.append(
            {
                "chunk_id": chunk.id,
                "video_id": chunk.video_id,
                "chunk_index": chunk.chunk_index,
                "start_time": chunk.start_time,
                "end_time": chunk.end_time,
                "text": chunk.text,
                "parent_text": chunk.parent_text or chunk.text,
                "vector_score": round(vec_scores.get(cid, 0.0), 4),
                "keyword_score": round(kw_scores.get(cid, 0.0), 4),
                "hybrid_score": round(rrf_score / max_rrf, 4),
            }
        )

    primary_query = queries[0]
    reranked = rerank_and_compress(
        query=primary_query,
        candidates=candidates,
        current_timestamp=current_timestamp,
        top_k=top_k,
        similarity_threshold=similarity_threshold,
    )
    for item in reranked:
        item["compressed_text"] = contextual_compress(item["text"], primary_query)
    return reranked
