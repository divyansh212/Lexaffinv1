"""Local embedding service using sentence-transformers (BGE small)."""
from functools import lru_cache
from typing import List

from sentence_transformers import SentenceTransformer

from app.core.config import settings


@lru_cache
def _load_model() -> SentenceTransformer:
    return SentenceTransformer(settings.embed_model_name)


def embed_texts(texts: List[str]) -> List[List[float]]:
    if not texts:
        return []
    model = _load_model()
    arr = model.encode(texts, show_progress_bar=False, normalize_embeddings=True)
    return arr.tolist()


def embed_one(text: str) -> List[float]:
    return embed_texts([text])[0]
