from __future__ import annotations

import math
import os
from typing import Any, Dict, List, Optional

from app.core.config import get_settings
from app.core.logging import get_logger
from app.services.embedding_service import embedding_service

logger = get_logger("clarivo.vector_store")


def _cosine_similarity(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return max(0.0, min(1.0, dot / (na * nb)))


class VectorStoreService:
    """
    Persistent ChromaDB vector store with strict tenant (user_id) and video_id
    metadata filtering. Falls back to an in-process store only if chromadb is
    not installed in the current environment.
    """

    def __init__(self) -> None:
        self.settings = get_settings()
        self._collection = None
        self._initialized = False
        self._memory_fallback: Dict[str, Dict[str, Any]] = {}

    def _ensure_collection(self):
        if self._initialized:
            return self._collection
        self._initialized = True
        try:
            import chromadb

            os.makedirs(self.settings.chroma_persist_directory, exist_ok=True)
            client = chromadb.PersistentClient(path=self.settings.chroma_persist_directory)
            self._collection = client.get_or_create_collection(
                name=self.settings.chroma_collection_name,
                metadata={"hnsw:space": "cosine"},
            )
            logger.info("Initialized persistent ChromaDB at %s", self.settings.chroma_persist_directory)
        except Exception as exc:
            logger.warning("ChromaDB unavailable (%s); using ephemeral in-memory vector store.", exc)
            self._collection = None
        return self._collection

    def upsert_chunks(
        self,
        user_id: str,
        video_id: str,
        chunks: List[Dict[str, Any]],
    ) -> int:
        if not chunks:
            return 0

        texts = [c["text"] for c in chunks]
        embeddings = embedding_service.embed_documents(texts)
        ids = [c["vector_id"] for c in chunks]
        metadatas = [
            {
                "chunk_id": str(c["id"]),
                "user_id": str(user_id),
                "video_id": str(video_id),
                "chunk_index": int(c["chunk_index"]),
                "start_time": float(c["start_time"]),
                "end_time": float(c["end_time"]),
                "topic": str(c.get("topic") or ""),
            }
            for c in chunks
        ]

        collection = self._ensure_collection()
        if collection is not None:
            collection.upsert(
                ids=ids,
                embeddings=embeddings,
                documents=texts,
                metadatas=metadatas,
            )
        else:
            for vid, text, emb, meta in zip(ids, texts, embeddings, metadatas):
                self._memory_fallback[vid] = {
                    "id": vid,
                    "document": text,
                    "embedding": emb,
                    "metadata": meta,
                }
        return len(ids)

    def similarity_search(
        self,
        query: str,
        user_id: str,
        video_ids: Optional[List[str]] = None,
        top_k: int = 8,
    ) -> List[Dict[str, Any]]:
        query_emb = embedding_service.embed_query(query)
        collection = self._ensure_collection()

        if collection is not None:
            where: Dict[str, Any]
            if video_ids:
                where = {
                    "$and": [
                        {"user_id": str(user_id)},
                        {"video_id": {"$in": [str(v) for v in video_ids]}},
                    ]
                }
            else:
                where = {"user_id": str(user_id)}

            try:
                results = collection.query(
                    query_embeddings=[query_emb],
                    n_results=max(1, top_k),
                    where=where,
                    include=["documents", "metadatas", "distances"],
                )
            except Exception as exc:
                logger.warning("ChromaDB query failed: %s", exc)
                return []

            docs = (results.get("documents") or [[]])[0]
            metas = (results.get("metadatas") or [[]])[0]
            dists = (results.get("distances") or [[]])[0]
            out: List[Dict[str, Any]] = []
            for doc, meta, dist in zip(docs, metas, dists):
                score = round(max(0.0, min(1.0, 1.0 - float(dist))), 4)
                out.append(
                    {
                        "chunk_id": meta.get("chunk_id", ""),
                        "video_id": meta.get("video_id", ""),
                        "chunk_index": int(meta.get("chunk_index", 0)),
                        "start_time": float(meta.get("start_time", 0.0)),
                        "end_time": float(meta.get("end_time", 0.0)),
                        "text": doc or "",
                        "score": score,
                    }
                )
            return out

        # Memory fallback with strict user_id and video_id filtering
        allowed_videos = set(video_ids) if video_ids else None
        scored = []
        for item in self._memory_fallback.values():
            meta = item["metadata"]
            if meta["user_id"] != str(user_id):
                continue
            if allowed_videos is not None and meta["video_id"] not in allowed_videos:
                continue
            score = _cosine_similarity(query_emb, item["embedding"])
            scored.append(
                {
                    "chunk_id": meta["chunk_id"],
                    "video_id": meta["video_id"],
                    "chunk_index": meta["chunk_index"],
                    "start_time": meta["start_time"],
                    "end_time": meta["end_time"],
                    "text": item["document"],
                    "score": round(score, 4),
                }
            )
        scored.sort(key=lambda x: x["score"], reverse=True)
        return scored[:top_k]

    def delete_video_vectors(self, user_id: str, video_id: str) -> None:
        collection = self._ensure_collection()
        if collection is not None:
            try:
                collection.delete(
                    where={
                        "$and": [
                            {"user_id": str(user_id)},
                            {"video_id": str(video_id)},
                        ]
                    }
                )
            except Exception as exc:
                logger.warning("Failed to delete ChromaDB vectors for video %s: %s", video_id, exc)
        else:
            keys_to_delete = [
                k
                for k, v in self._memory_fallback.items()
                if v["metadata"]["user_id"] == str(user_id) and v["metadata"]["video_id"] == str(video_id)
            ]
            for k in keys_to_delete:
                self._memory_fallback.pop(k, None)


vector_store = VectorStoreService()
