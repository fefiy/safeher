"""Where law chunks live: local JSON files searched in memory (the default), or Neon
PostgreSQL + pgvector (optional, for later)."""

from __future__ import annotations

import json
import logging
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Protocol

from .embed import Embedder, content_hash

log = logging.getLogger("safeher_rag")

SOURCES = ("law", "lawyer_note", "seed_summary")


@dataclass
class Chunk:
    source: str
    law_name: str
    article: str
    title: str
    language: str
    content: str
    version: str = ""
    approved: bool = False
    chunk_no: int = 0
    id: int | None = None
    embedding: list[float] | None = field(default=None, repr=False)

    def embed_text(self) -> str:
        # The law and article name help matching ("Criminal Code 564"), the title most of all.
        return f"{self.law_name} {self.article}. {self.title}\n{self.content}"


@dataclass
class Hit:
    chunk: Chunk
    score: float  # cosine similarity, 0..1 for normalized vectors


class Store(Protocol):
    def search(self, vector: list[float], text: str, k: int, include_unapproved: bool) -> list[Hit]: ...

    def upsert(self, chunks: list[Chunk]) -> int: ...


def rank(hits: list[Hit], threshold: float, top_k: int) -> list[Hit]:
    """Drop weak matches, then lawyer notes first, then by similarity (SPEC M7)."""
    good = [h for h in hits if h.score >= threshold]
    good.sort(key=lambda h: (h.chunk.source != "lawyer_note", -h.score))
    return good[:top_k]


def load_chunk_file(path: Path) -> list[Chunk]:
    rows = json.loads(path.read_text(encoding="utf-8"))
    chunks = []
    for row in rows:
        row = {k: v for k, v in row.items() if not k.startswith("_")}
        chunk = Chunk(**row)
        if chunk.source not in SOURCES:
            raise ValueError(f"{path.name}: unknown source {chunk.source!r}")
        chunks.append(chunk)
    return chunks


def chunk_files(paths: tuple[Path, ...] | list[Path]) -> list[Path]:
    """Files to load: each path is a JSON file or a folder of them (e.g. data/laws/).
    Paths that do not exist are skipped, so optional files can stay in the list."""
    out: list[Path] = []
    for p in paths:
        if p.is_dir():
            out += sorted(f for f in p.glob("*.json") if not f.name.startswith("."))
        elif p.exists():
            out.append(p)
    return out


def chunk_to_row(c: Chunk) -> dict:
    row = asdict(c)
    row.pop("id")
    row.pop("embedding")
    return row


def chunk_key(c: Chunk) -> tuple:
    return (c.source, c.law_name, c.article, c.language, c.version, c.chunk_no)


def write_chunk_file(path: Path, chunks: list[Chunk]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps([chunk_to_row(c) for c in chunks], ensure_ascii=False, indent=2)
    path.write_text(text + "\n", encoding="utf-8")


class EmbeddingCache:
    """Embeddings saved next to the data (data/.cache/), so the service does not embed
    every article again at each start. Keyed by model + text: a changed article or another
    model is embedded again; nothing goes stale."""

    def __init__(self, path: Path | None) -> None:
        self.path = path
        self.vectors: dict[str, list[float]] = {}
        self.dirty = False
        if path and path.exists():
            import numpy as np

            try:
                with np.load(path) as data:
                    self.vectors = {k: list(map(float, v)) for k, v in zip(data["keys"], data["vectors"])}
            except Exception:  # a broken cache is only slower, never wrong
                log.warning("Ignoring unreadable embedding cache %s", path)
                self.vectors = {}

    @staticmethod
    def key(model: str, text: str) -> str:
        return content_hash(f"{model}\n{text}")

    def get(self, key: str) -> list[float] | None:
        return self.vectors.get(key)

    def put(self, key: str, vector: list[float]) -> None:
        self.vectors[key] = vector
        self.dirty = True

    def save(self) -> None:
        if not (self.path and self.dirty):
            return
        import numpy as np

        self.path.parent.mkdir(parents=True, exist_ok=True)
        keys = list(self.vectors)
        tmp = self.path.with_suffix(".tmp.npz")
        np.savez(tmp, keys=np.array(keys), vectors=np.array([self.vectors[k] for k in keys], dtype=np.float32))
        tmp.replace(self.path)
        self.dirty = False


class MemoryStore:
    """Law chunks from local JSON files, searched in memory. Same ranking rules as the
    database. A few thousand articles take well under a second to search."""

    def __init__(self, embedder: Embedder, chunks: list[Chunk] | None = None, cache: EmbeddingCache | None = None) -> None:
        self.embedder = embedder
        self.cache = cache or EmbeddingCache(None)
        self.chunks: list[Chunk] = []
        self._matrix = None
        if chunks:
            self.upsert(chunks)

    @classmethod
    def from_files(cls, embedder: Embedder, files: tuple[Path, ...], cache_path: Path | None = None) -> "MemoryStore":
        chunks: list[Chunk] = []
        for f in chunk_files(files):
            chunks += load_chunk_file(f)
        # The starter summaries are only a stand-in: once real law text is loaded they would
        # repeat it in weaker words, so they are left out.
        if any(c.source == "law" for c in chunks):
            dropped = sum(c.source == "seed_summary" for c in chunks)
            chunks = [c for c in chunks if c.source != "seed_summary"]
            if dropped:
                log.info("Law text found: left out %d starter summaries", dropped)
        return cls(embedder, chunks, EmbeddingCache(cache_path))

    def upsert(self, chunks: list[Chunk]) -> int:
        model = getattr(self.embedder, "name", "embedder")
        todo: list[tuple[Chunk, str]] = []
        for c in chunks:
            if c.embedding is not None:
                continue
            key = EmbeddingCache.key(model, c.embed_text())
            cached = self.cache.get(key)
            if cached is not None:
                c.embedding = cached
            else:
                todo.append((c, key))
        if todo:
            log.info("Embedding %d new chunks with %s", len(todo), model)
            for i in range(0, len(todo), 64):
                batch = todo[i : i + 64]
                for (c, key), v in zip(batch, self.embedder.embed([c.embed_text() for c, _ in batch])):
                    c.embedding = v
                    self.cache.put(key, v)
            self.cache.save()
        for i, c in enumerate(chunks, start=len(self.chunks) + 1):
            c.id = c.id or i
        self.chunks += chunks
        self._matrix = None
        return len(chunks)

    def _vectors(self):
        import numpy as np

        if self._matrix is None:
            self._matrix = np.array([c.embedding for c in self.chunks], dtype=np.float32).reshape(len(self.chunks), -1)
        return self._matrix

    def search(self, vector: list[float], text: str, k: int, include_unapproved: bool) -> list[Hit]:
        import numpy as np

        if not self.chunks:
            return []
        # Vectors are normalized, so a dot product is the cosine similarity.
        scores = self._vectors() @ np.asarray(vector, dtype=np.float32)
        allowed = [i for i, c in enumerate(self.chunks) if c.approved or include_unapproved]
        allowed.sort(key=lambda i: -scores[i])
        return [Hit(self.chunks[i], float(scores[i])) for i in allowed[: max(k * 4, 20)]]


class PgStore:
    """Neon PostgreSQL with pgvector (schema in rag/schema.sql)."""

    def __init__(self, dsn: str) -> None:
        import psycopg
        from pgvector.psycopg import register_vector

        self._psycopg = psycopg
        self._register = register_vector
        self.dsn = dsn

    def _connect(self):
        conn = self._psycopg.connect(self.dsn, autocommit=True)
        self._register(conn)
        return conn

    def search(self, vector: list[float], text: str, k: int, include_unapproved: bool) -> list[Hit]:
        import numpy as np

        q = np.array(vector, dtype=np.float32)
        sql = """
            select id, source, law_name, article, title, language, content, version, approved, chunk_no,
                   1 - (embedding <=> %(q)s) as score
            from law_chunks
            where approved or %(drafts)s
            order by embedding <=> %(q)s
            limit %(n)s
        """
        with self._connect() as conn:
            rows = conn.execute(sql, {"q": q, "drafts": include_unapproved, "n": max(k * 4, 20)}).fetchall()
        hits = []
        for r in rows:
            chunk = Chunk(
                id=r[0], source=r[1], law_name=r[2], article=r[3], title=r[4], language=r[5],
                content=r[6], version=r[7], approved=r[8], chunk_no=r[9],
            )
            hits.append(Hit(chunk, float(r[10])))
        return hits

    def upsert(self, chunks: list[Chunk]) -> int:
        import numpy as np

        sql = """
            insert into law_chunks
              (source, law_name, article, title, language, content, version, approved, chunk_no, embedding)
            values (%(source)s, %(law_name)s, %(article)s, %(title)s, %(language)s, %(content)s,
                    %(version)s, %(approved)s, %(chunk_no)s, %(embedding)s)
            on conflict (source, law_name, article, language, version, chunk_no) do update set
              title = excluded.title, content = excluded.content,
              approved = excluded.approved, embedding = excluded.embedding
        """
        with self._connect() as conn, conn.cursor() as cur:
            for c in chunks:
                row = asdict(c)
                row.pop("id")
                row["embedding"] = np.array(c.embedding, dtype=np.float32)
                cur.execute(sql, row)
        return len(chunks)
