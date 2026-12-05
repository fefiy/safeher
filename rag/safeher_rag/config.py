"""Settings for the legal RAG service, read from the environment (or rag/.env)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"


DEFAULT_FILES = "data/laws,data/lawyer_notes.json,data/seed_articles.json"


def _load_dotenv() -> None:
    """Tiny .env reader so the service runs without python-dotenv. Real env wins."""
    path = ROOT / ".env"
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _flag(name: str, default: bool = False) -> bool:
    value = os.environ.get(name, "").strip().lower()
    if not value:
        return default
    return value in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    database_url: str | None
    store: str  # "pg" | "memory"
    embedder: str  # "bge" | "hash"
    embed_model: str
    threshold: float
    top_k: int
    include_unapproved: bool
    groq_api_key: str | None
    groq_model: str
    service_key: str | None
    memory_files: tuple[Path, ...]
    cache_path: Path | None
    allow_unauthenticated: bool = False


def load_settings() -> Settings:
    _load_dotenv()
    database_url = os.environ.get("DATABASE_URL", "").strip() or None
    store = os.environ.get("RAG_STORE", "").strip().lower() or ("pg" if database_url else "memory")
    memory_files = tuple(
        Path(p) if Path(p).is_absolute() else ROOT / p
        # Files or folders. data/laws/ holds the law texts made by `ingest.py --pdf`.
        for p in (os.environ.get("RAG_MEMORY_FILES") or DEFAULT_FILES).split(",")
        if p.strip()
    )
    return Settings(
        database_url=database_url,
        store=store,
        embedder=os.environ.get("RAG_EMBEDDER", "bge").strip().lower(),
        embed_model=os.environ.get("RAG_EMBED_MODEL", "BAAI/bge-m3").strip(),
        # Cosine similarity a chunk needs to count as a match. Tune with eval.py.
        threshold=float(os.environ.get("RAG_THRESHOLD", "0.5")),
        top_k=int(os.environ.get("RAG_TOP_K", "5")),
        # Only lawyer-approved rows are used, unless this is on (development and demos).
        include_unapproved=_flag("RAG_INCLUDE_UNAPPROVED"),
        groq_api_key=os.environ.get("GROQ_API_KEY", "").strip() or None,
        groq_model=os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b").strip(),
        service_key=os.environ.get("RAG_SERVICE_KEY", "").strip() or None,
        allow_unauthenticated=_flag("RAG_ALLOW_UNAUTHENTICATED"),
        memory_files=memory_files,
        # Saved embeddings, so a restart does not embed every article again. "off" disables it.
        cache_path=_cache_path(os.environ.get("RAG_CACHE", "").strip()),
    )


def _cache_path(value: str) -> Path | None:
    if value.lower() in {"off", "none", "false", "0"}:
        return None
    path = Path(value or "data/.cache/embeddings.npz")
    return path if path.is_absolute() else ROOT / path
