from __future__ import annotations

from typing import Any, Dict, List

from app.core.config import get_settings


def estimate_tokens(text: str) -> int:
    """Fast token count approximation (~4 chars per token for English)."""
    return max(1, len(text) // 4)


def build_timestamped_chunks(
    segments: List[Dict[str, Any]],
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
) -> List[Dict[str, Any]]:
    """
    Create timestamp-preserving semantic chunks from transcript segments.
    Also attaches a broader `parent_text` window (previous + current + next chunk)
    for parent-document retrieval.
    """
    if not segments:
        return []

    settings = get_settings()
    max_chars = chunk_size or settings.chunk_size
    overlap_chars = chunk_overlap if chunk_overlap is not None else settings.chunk_overlap

    raw_chunks: List[Dict[str, Any]] = []
    current_segs: List[Dict[str, Any]] = []
    current_len = 0

    for seg in segments:
        seg_text = seg["text"].strip()
        if not seg_text:
            continue

        if current_segs and (current_len + len(seg_text) + 1 > max_chars):
            chunk_text = " ".join(s["text"] for s in current_segs).strip()
            raw_chunks.append(
                {
                    "chunk_index": len(raw_chunks),
                    "start_time": round(float(current_segs[0]["start_time"]), 2),
                    "end_time": round(float(current_segs[-1]["end_time"]), 2),
                    "text": chunk_text,
                    "token_estimate": estimate_tokens(chunk_text),
                }
            )

            # Build overlapping tail from the end of current_segs
            overlap_segs: List[Dict[str, Any]] = []
            overlap_len = 0
            for prev in reversed(current_segs):
                if overlap_len + len(prev["text"]) > overlap_chars and overlap_segs:
                    break
                overlap_segs.insert(0, prev)
                overlap_len += len(prev["text"]) + 1

            current_segs = overlap_segs
            current_len = sum(len(s["text"]) + 1 for s in current_segs)

        current_segs.append(seg)
        current_len += len(seg_text) + 1

    if current_segs:
        chunk_text = " ".join(s["text"] for s in current_segs).strip()
        raw_chunks.append(
            {
                "chunk_index": len(raw_chunks),
                "start_time": round(float(current_segs[0]["start_time"]), 2),
                "end_time": round(float(current_segs[-1]["end_time"]), 2),
                "text": chunk_text,
                "token_estimate": estimate_tokens(chunk_text),
            }
        )

    # Attach parent-document context (surrounding window)
    for i, chunk in enumerate(raw_chunks):
        neighbors = []
        if i > 0:
            neighbors.append(raw_chunks[i - 1]["text"][-320:])
        neighbors.append(chunk["text"])
        if i + 1 < len(raw_chunks):
            neighbors.append(raw_chunks[i + 1]["text"][:320])
        chunk["parent_text"] = " ... ".join(n.strip() for n in neighbors if n.strip())

    return raw_chunks
