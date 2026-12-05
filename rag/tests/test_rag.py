from __future__ import annotations

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from safeher_rag.answer import DISCLAIMER, Answerer
from safeher_rag.api import create_app
from safeher_rag.articles import ethiopic_to_int, split_articles
from safeher_rag.config import DATA, load_settings
from safeher_rag.danger import signals_danger
from safeher_rag.embed import HashEmbedder
from safeher_rag.store import Chunk, Hit, MemoryStore, rank


@pytest.fixture()
def settings(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("RAG_SERVICE_KEY", raising=False)
    base = load_settings()
    return replace(
        base, store="memory", embedder="hash", include_unapproved=True, threshold=0.2,
        groq_api_key=None, service_key=None, memory_files=(DATA / "seed_articles.json",),
    )


@pytest.fixture()
def answerer(settings):
    embedder = HashEmbedder()
    store = MemoryStore.from_files(embedder, settings.memory_files)
    return Answerer(settings, store, embedder, llm=None)


def test_ethiopic_numerals():
    assert ethiopic_to_int("፭፻፷፬") == 564
    assert ethiopic_to_int("፯") == 7
    assert ethiopic_to_int("፻") == 100
    assert ethiopic_to_int("፳፩") == 21
    assert ethiopic_to_int("213") == 213


def test_split_articles_english_and_cross_references():
    text = """CHAPTER III
Article 564.- Violence against a Marriage Partner
The relevant provisions apply to a person who causes injury.
Article 556 applies where the injury is grave.
Article 565.- Female Circumcision
Whosoever circumcises a woman of any age is punishable.
12
Federal Negarit Gazeta No. 1
Article 566.
Infibulation of the Female Genitalia
Whosoever infibulates the genitalia of a woman."""
    arts = split_articles(text)
    assert [a.number for a in arts] == [564, 565, 566]
    assert "Article 556 applies" in arts[0].content  # a cross-reference, not a new article
    assert arts[0].title == "Violence against a Marriage Partner"
    assert arts[2].title == "Infibulation of the Female Genitalia"
    assert "Negarit" not in arts[1].content


def test_split_articles_amharic():
    text = "አንቀጽ ፮. ፈቃድ\nጋብቻ የሚፈጸመው በተጋቢዎቹ ነጻ ፈቃድ ነው።\nአንቀጽ ፯. ዕድሜ\nማንኛውም ሰው ዐሥራ ስምንት ዓመት ሳይሞላው ጋብቻ መፈጸም አይችልም።"
    arts = split_articles(text)
    assert [(a.number, a.title) for a in arts] == [(6, "ፈቃድ"), (7, "ዕድሜ")]


def test_danger_words():
    assert signals_danger("He has a knife and will kill me")
    assert signals_danger("ይገድለኛል")
    assert not signals_danger("My husband says his salary is only his")


def test_rank_prefers_lawyer_notes_and_drops_weak():
    law = Chunk("law", "Criminal Code", "Art. 564", "t", "en", "c", approved=True)
    note = Chunk("lawyer_note", "Criminal Code", "Art. 564", "t", "en", "c", approved=True)
    weak = Chunk("law", "Family Code", "Art. 7", "t", "en", "c", approved=True)
    out = rank([Hit(law, 0.8), Hit(note, 0.6), Hit(weak, 0.1)], threshold=0.5, top_k=5)
    assert [h.chunk.source for h in out] == ["lawyer_note", "law"]


def test_unapproved_rows_are_hidden_by_default(settings):
    embedder = HashEmbedder()
    store = MemoryStore.from_files(embedder, settings.memory_files)
    strict = Answerer(replace(settings, include_unapproved=False), store, embedder, llm=None)
    assert strict.ask("My husband beats me", "en") == {"type": "fallback"}


def test_answer_without_model_cites_articles(answerer):
    out = answerer.ask("My husband beats me and causes injury. Is violence against a marriage partner a crime?", "en")
    assert out["type"] == "answer"
    assert out["citations"][0]["article"] == "Art. 564"
    assert out["text"].endswith(DISCLAIMER["en"])


def test_sos_before_retrieval(answerer):
    assert answerer.ask("he is here right now with a gun", "en") == {"type": "sos"}


def test_model_can_only_cite_retrieved_rows(answerer):
    def fake_llm(messages):
        return {"answerable": True, "answer": "Under the Criminal Code, Art. 564, this is a crime.", "used": [999, 1]}

    answerer.llm = fake_llm
    out = answerer.ask("violence against a marriage partner injury", "am")
    assert out["type"] == "answer"
    assert out["text"].endswith(DISCLAIMER["am"])
    assert all(c["lawName"] for c in out["citations"])
    # id 999 does not exist, so only real rows are cited.
    assert {c["article"] for c in out["citations"]} <= {c.article for c in answerer.store.chunks}
    assert out["citations"][0]["article"] == "Art. 564"


def test_model_says_not_answerable(answerer):
    answerer.llm = lambda messages: {"answerable": False, "answer": "", "used": []}
    assert answerer.ask("violence against a marriage partner injury", "en") == {"type": "fallback"}


def test_api_key_and_body(settings, answerer):
    unconfigured = TestClient(create_app(answerer=answerer, settings=settings))
    assert unconfigured.post("/ask", json={"text": "hello", "lang": "en"}).status_code == 503
    assert unconfigured.get("/stats").status_code == 503
    assert unconfigured.get("/health").json()["ok"] is True

    keyed = replace(settings, service_key="s3cret")
    client = TestClient(create_app(answerer=answerer, settings=keyed))
    assert client.post("/ask", json={"text": "hello", "lang": "en"}).status_code == 401
    res = client.post("/ask", json={"text": "he has a knife", "language": "en"}, headers={"x-rag-key": "s3cret"})
    assert res.status_code == 200 and res.json() == {"type": "sos"}
    assert client.post("/ask", json={"text": "", "lang": "en"}, headers={"x-rag-key": "s3cret"}).status_code == 422
    assert client.get("/health").json()["ok"] is True


# --- Local files (no database) ---------------------------------------------------------


def _law(article: str, content: str, approved: bool = False) -> Chunk:
    return Chunk("law", "Criminal Code", article, f"Title {article}", "en", content, version="2004", approved=approved)


class CountingEmbedder(HashEmbedder):
    def __init__(self) -> None:
        self.calls = 0

    def embed(self, texts):
        self.calls += len(texts)
        return super().embed(texts)


def test_folder_of_law_files_replaces_starter_summaries(tmp_path):
    from safeher_rag.store import write_chunk_file

    laws = tmp_path / "laws"
    write_chunk_file(laws / "criminal-code-en.json", [_law("Art. 564", "violence against a marriage partner injury")])
    store = MemoryStore.from_files(HashEmbedder(), (laws, DATA / "seed_articles.json", tmp_path / "missing.json"))
    assert {c.source for c in store.chunks} == {"law"}  # seed summaries left out, missing file skipped
    hits = store.search(HashEmbedder().embed(["marriage partner violence"])[0], "", 5, include_unapproved=True)
    assert hits[0].chunk.article == "Art. 564"
    assert store.search(hits[0].chunk.embedding, "", 5, include_unapproved=False) == []  # not approved yet


def test_embedding_cache_skips_unchanged_chunks(tmp_path):
    from safeher_rag.store import write_chunk_file

    files = (tmp_path / "laws",)
    write_chunk_file(files[0] / "cc.json", [_law("Art. 564", "one"), _law("Art. 565", "two")])
    cache = tmp_path / ".cache" / "emb.npz"
    first = CountingEmbedder()
    MemoryStore.from_files(first, files, cache)
    assert first.calls == 2 and cache.exists()

    write_chunk_file(files[0] / "cc.json", [_law("Art. 564", "one"), _law("Art. 565", "two, amended")])
    second = CountingEmbedder()
    store = MemoryStore.from_files(second, files, cache)
    assert second.calls == 1  # only the changed article is embedded again
    assert len(store.chunks) == 2


def test_ingest_keeps_approval_of_unchanged_articles_and_approves_by_article(tmp_path):
    import ingest
    from safeher_rag.store import load_chunk_file

    out = tmp_path / "cc.json"
    ingest.write_local([_law("Art. 564", "one"), _law("Art. 565", "two")], out)
    ingest.approve(out, "art. 564, Art. 565", everything=False)
    assert all(c.approved for c in load_chunk_file(out))

    ingest.write_local([_law("Art. 564", "one"), _law("Art. 565", "two, amended")], out)
    assert {c.article: c.approved for c in load_chunk_file(out)} == {"Art. 564": True, "Art. 565": False}

    with pytest.raises(SystemExit):
        ingest.approve(out, None, everything=False)  # must say what a lawyer checked


def test_stats_counts_without_text(settings, answerer):
    keyed = replace(settings, service_key="s3cret")
    client = TestClient(create_app(answerer=answerer, settings=keyed))
    body = client.get("/stats", headers={"x-rag-key": "s3cret"}).json()
    assert body["chunks"] == len(answerer.store.chunks)
    assert "content" not in str(body)
