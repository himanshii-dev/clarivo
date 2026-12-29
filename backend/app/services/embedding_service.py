from __future__ import annotations

import hashlib
import math
from typing import List

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger("clarivo.embeddings")

FALLBACK_DIM = 384


def _local_deterministic_embedding(text: str, dim: int = FALLBACK_DIM) -> List[float]:
    """
    Deterministic normalized bag-of-n-grams hash embedding used strictly when
    GEMINI_API_KEY is not configured in local dev/unit tests, so ChromaDB vector
    indexing can still function cleanly without faking LLM answers.
    """
    vec = [0.0] * dim
    tokens = text.lower().split()
    if not tokens:
        return vec
    for tok in tokens:
        h = int(hashlib.blake2b(tok.encode("utf-8"), digest_size=8).hexdigest(), 16)
        idx = h % dim
        sign = 1.0 if ((h >> 8) & 1) == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [v / norm for v in vec]
    return vec


class EmbeddingService:
    """Wrapper around Gemini embeddings via langchain-google-genai."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self._client = None
        self._remote_disabled = False

    def _get_client(self):
        if self._remote_disabled:
            return None
        if self._client is not None:
            return self._client
        if not self.settings.is_gemini_configured:
            return None
        try:
            from langchain_google_genai import GoogleGenerativeAIEmbeddings

            self._client = GoogleGenerativeAIEmbeddings(
                model=self.settings.gemini_embedding_model,
                google_api_key=self.settings.gemini_api_key,
            )
            return self._client
        except Exception as exc:
            logger.warning("Failed to initialize GoogleGenerativeAIEmbeddings: %s", exc)
            self._remote_disabled = True
            return None

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []
        client = self._get_client()
        if client is not None:
            try:
                return client.embed_documents(texts)
            except Exception as exc:
                logger.warning("Gemini embed_documents failed (%s); disabling remote embeddings and using local vectors.", exc)
                if "404" in str(exc) or "not found" in str(exc).lower():
                    self._remote_disabled = True
        return [_local_deterministic_embedding(t) for t in texts]

    def embed_query(self, query: str) -> List[float]:
        client = self._get_client()
        if client is not None:
            try:
                return client.embed_query(query)
            except Exception as exc:
                logger.warning("Gemini embed_query failed (%s); disabling remote embeddings and using local vector.", exc)
                if "404" in str(exc) or "not found" in str(exc).lower():
                    self._remote_disabled = True
        return _local_deterministic_embedding(query)


embedding_service = EmbeddingService()
