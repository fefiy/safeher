"""Text embeddings. BGE-M3 for real use; a hashing embedder for tests and offline dev."""

from __future__ import annotations

import hashlib
import math
import re
from typing import Protocol

DIM = 1024


class Embedder(Protocol):
    name: str

    def embed(self, texts: list[str]) -> list[list[float]]: ...


class BgeEmbedder:
    """BAAI/bge-m3 (multilingual, 1024 dims, normalized). Loaded on first use (~2 GB)."""

    def __init__(self, model: str = "BAAI/bge-m3") -> None:
        self.name = model
        self._model = None

    def embed(self, texts: list[str]) -> list[list[float]]:
        if self._model is None:
            from sentence_transformers import SentenceTransformer  # optional dependency

            self._model = SentenceTransformer(self.name)
        vectors = self._model.encode(texts, normalize_embeddings=True, batch_size=16)
        return [list(map(float, v)) for v in vectors]


_TOKEN = re.compile(r"\w+", re.UNICODE)


class HashEmbedder:
    """Bag of words and character trigrams hashed into 1024 dims. No model download;
    only good for tests and trying the service without the ML packages. It does not
    match across languages."""

    name = "hash"

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [self._one(t) for t in texts]

    def _one(self, text: str) -> list[float]:
        vec = [0.0] * DIM
        words = [w for w in _TOKEN.findall(text.lower()) if len(w) > 2 or not w.isascii()]
        feats = list(words)
        for w in words:
            padded = f"#{w}#"
            feats += [padded[i : i + 3] for i in range(len(padded) - 2)]
        for f in feats:
            h = int.from_bytes(hashlib.blake2b(f.encode(), digest_size=8).digest(), "little")
            vec[h % DIM] += 1.0 if (h >> 40) & 1 else -1.0
        norm = math.sqrt(sum(x * x for x in vec)) or 1.0
        return [x / norm for x in vec]


def make_embedder(kind: str, model: str) -> Embedder:
    if kind == "hash":
        return HashEmbedder()
    return BgeEmbedder(model)


def cosine(a: list[float], b: list[float]) -> float:
    """Both vectors are normalized, so the dot product is the cosine similarity."""
    return sum(x * y for x, y in zip(a, b))


def content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]
