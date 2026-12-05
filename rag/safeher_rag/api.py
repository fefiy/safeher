"""FastAPI app: POST /ask and GET /health. Only the Next.js API calls this service."""

from __future__ import annotations

import hmac
from functools import lru_cache
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from .answer import Answerer, groq_chat
from .config import Settings, load_settings
from .embed import make_embedder
from .store import MemoryStore, PgStore


class AskBody(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    text: str = Field(min_length=1, max_length=2000)
    lang: Literal["en", "am", "om", "ti"] = Field(default="en", alias="language")


def build_answerer(settings: Settings) -> Answerer:
    embedder = make_embedder(settings.embedder, settings.embed_model)
    if settings.store == "pg":
        if not settings.database_url:
            raise RuntimeError("RAG_STORE=pg needs DATABASE_URL")
        store = PgStore(settings.database_url)
    else:
        store = MemoryStore.from_files(embedder, settings.memory_files, settings.cache_path)
    return Answerer(settings, store, embedder, groq_chat(settings))


def create_app(answerer: Answerer | None = None, settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    app = FastAPI(title="SafeHer legal RAG", docs_url=None, redoc_url=None, openapi_url=None)

    @lru_cache(maxsize=1)
    def get_answerer() -> Answerer:
        return answerer or build_answerer(settings)

    def check_key(x_rag_key: str | None = Header(default=None)) -> None:
        if not settings.service_key:
            if settings.allow_unauthenticated:
                return
            raise HTTPException(status_code=503, detail="service_key_not_configured")
        if not hmac.compare_digest(x_rag_key or "", settings.service_key):
            raise HTTPException(status_code=401, detail="unauthorized")

    @app.get("/health")
    def health() -> dict:
        return {"ok": True, "store": settings.store, "embedder": settings.embedder}

    @app.get("/stats", dependencies=[Depends(check_key)])
    def stats() -> dict:
        # Counts only (no text): how much law the service has loaded, for the demo check.
        store = get_answerer().store
        chunks = getattr(store, "chunks", None)
        if chunks is None:
            return {"store": settings.store}
        laws: dict[str, dict[str, int]] = {}
        for c in chunks:
            entry = laws.setdefault(f"{c.law_name} [{c.language}]", {"chunks": 0, "approved": 0})
            entry["chunks"] += 1
            entry["approved"] += c.approved
        return {"store": settings.store, "chunks": len(chunks), "laws": laws}

    @app.post("/ask", dependencies=[Depends(check_key)])
    def ask(body: AskBody) -> dict:
        # The question is never logged or stored here.
        return get_answerer().ask(body.text, body.lang)

    return app


app = create_app()
