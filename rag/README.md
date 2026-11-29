# SafeHer legal RAG (Track E)

Python service behind **Know your rights**: it answers a legal question from Ethiopian law and cites the articles. Only the Next.js API calls it (`POST /api/rights/ask` → `POST /ask` here). The app never calls it directly.

```
question ─► danger words? ─► {type: "sos"}
          └► embed (BGE-M3) ─► law_chunks (Neon pgvector), approved rows only
                 ─► drop matches below RAG_THRESHOLD, lawyer notes first, top 5
                 ─► none left → {type: "fallback"} (the app shows free legal aid and "Ask a lawyer")
                 ─► Groq answers from those extracts only → {type: "answer", text, citations}
```

Citations are built from the rows that were found, never from what the model writes. With no `GROQ_API_KEY` the service still answers, listing the matching articles. For Amharic and Afaan Oromo, the Next.js route asks in English and translates the answer with Addis AI (when `ADDIS_AI_API_KEY` is set), because Groq is weak in both.

## Run it

```bash
cd rag
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt          # Windows (Linux/macOS: .venv/bin/pip)
.venv/Scripts/pip install -r requirements-ml.txt       # BGE-M3 (~2 GB download on first use)
cp .env.example .env                                     # then fill it in
.venv/Scripts/python -m uvicorn safeher_rag.api:app --port 8000
```

In `web/.env`: `RAG_SERVICE_URL=http://localhost:8000`, and the same `RAG_SERVICE_KEY` as in `rag/.env`.

**Without Neon:** leave `DATABASE_URL` empty. The service keeps the chunks from `RAG_MEMORY_FILES` in memory. The starter file `data/seed_articles.json` holds short summaries that are **not** the official text and are **not lawyer-approved**, so they are used only when `RAG_INCLUDE_UNAPPROVED=true` (development and demos).

## Load the law (Neon)

1. Create a Neon project and put its connection string in `DATABASE_URL`.
2. `python ingest.py --init` creates `law_chunks` (pgvector `vector(1024)`, HNSW cosine index, text index) from `schema.sql`.
3. Put the official PDFs in `rag/laws/` (gitignored): Criminal Code 414/2004, Revised Family Code 213/2000, Constitution (Art. 34, 35), English and Amharic.
4. Check the split first, then load:
   ```bash
   python ingest.py --pdf laws/criminal-code-en.pdf --law "Criminal Code (Proclamation 414/2004)" --lang en --version 2004 --dry-run
   python ingest.py --pdf laws/criminal-code-en.pdf --law "Criminal Code (Proclamation 414/2004)" --lang en --version 2004
   python ingest.py --pdf laws/family-code-am.pdf --law "የተሻሻለው የቤተሰብ ሕግ (አዋጅ 213/2000)" --lang am --version 2000 --ocr
   ```
   `--ocr` reads scanned pages with tesseract (install the program and the `amh` language pack).
5. Law text goes in with `approved = false`. After a lawyer checks it:
   `update law_chunks set approved = true where law_name = '…' and version = '…';`
6. Lawyer notes: copy `data/lawyer_notes.example.json` to `data/lawyer_notes.json`, write the notes, set `approved: true` on the reviewed ones, then `python ingest.py --json data/lawyer_notes.json`. Notes rank above law text.

## Test and tune

```bash
.venv/Scripts/python -m pytest          # unit tests (no model, no database)
.venv/Scripts/python eval.py --verbose  # test questions against retrieval, and a threshold sweep
```

`data/test_questions.json` is a starter set of 24 questions (en, am, om, ti). Grow it to 50 with lawyer-approved answers, run `eval.py` after every change, and set `RAG_THRESHOLD` to the best value it reports. Run it with `RAG_EMBEDDER=bge`: the `hash` embedder is only for tests and can't match by meaning or across languages.
