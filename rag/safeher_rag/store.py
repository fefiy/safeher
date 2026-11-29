"""Where law chunks live: Neon PostgreSQL + pgvector, or memory (JSON files) for dev."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Protocol

from .embed import Embedder, cosine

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


class MemoryStore:
    """Everything in memory, embedded at start-up. For development, tests and demos
    without Neon. Same ranking rules as the database."""

    def __init__(self, embedder: Embedder, chunks: list[Chunk] | None = None) -> None:
        self.embedder = embedder
        self.chunks: list[Chunk] = []
        if chunks:
            self.upsert(chunks)

    @classmethod
    def from_files(cls, embedder: Embedder, files: tuple[Path, ...]) -> "MemoryStore":
        chunks: list[Chunk] = []
        for f in files:
            if f.exists():
                chunks += load_chunk_file(f)
        return cls(embedder, chunks)

    def upsert(self, chunks: list[Chunk]) -> int:
        missing = [c for c in chunks if c.embedding is None]
        if missing:
            for c, v in zip(missing, self.embedder.embed([c.embed_text() for c in missing])):
                c.embedding = v
        for i, c in enumerate(chunks, start=len(self.chunks) + 1):
            c.id = c.id or i
        self.chunks += chunks
        return len(chunks)

    def search(self, vector: list[float], text: str, k: int, include_unapproved: bool) -> list[Hit]:
        pool = [c for c in self.chunks if c.approved or include_unapproved]
        hits = [Hit(c, cosine(vector, c.embedding or [])) for c in pool]
        hits.sort(key=lambda h: -h.score)
        return hits[: max(k * 4, 20)]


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
