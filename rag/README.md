# SafeHer legal RAG (Track E)

Python service behind **Know your rights**: it answers a legal question from Ethiopian law and cites the articles. Only the Next.js API calls it (`POST /api/rights/ask` → `POST /ask` here). The app never calls it directly.

```
question ─► danger words? ─► {type: "sos"}
          └► embed (BGE-M3) ─► law articles from local files (data/laws/), approved rows only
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

Everything runs on this machine: no database. The law articles are JSON files in `data/` (searched in memory, well under a second for a few thousand articles) and their embeddings are saved in `data/.cache/` so restarts are fast. Neon/pgvector is still supported (`DATABASE_URL`, see the end), but not needed.

**Before a demo:** download the model once on the demo laptop (not on venue Wi-Fi) and embed everything ahead of time:

```bash
.venv/bin/python ingest.py --warm     # downloads BGE-M3 (~2 GB) the first time, then fills data/.cache/
curl -H "x-rag-key: $RAG_SERVICE_KEY" localhost:8000/stats   # counts per law: chunks and approved
```

## Load the law (local files)

1. Put the official PDFs in `rag/laws/` (gitignored): Criminal Code 414/2004, Revised Family Code 213/2000, Constitution (Art. 34, 35), English and Amharic.
2. Check the split first, then write the articles to `data/laws/`:
   ```bash
   python ingest.py --pdf laws/criminal-code-en.pdf --law "Criminal Code (Proclamation 414/2004)" --lang en --version 2004 --dry-run
   python ingest.py --pdf laws/criminal-code-en.pdf --law "Criminal Code (Proclamation 414/2004)" --lang en --version 2004
   python ingest.py --pdf laws/family-code-am.pdf --law "የተሻሻለው የቤተሰብ ሕግ (አዋጅ 213/2000)" --lang am --version 2000 --ocr
   ```
   Each PDF becomes `data/laws/<pdf name>.json` (commit these: the law is public, and teammates then need no PDFs or OCR). `--ocr` reads scanned pages with tesseract (install the program and the `amh` language pack).
3. Articles come in with `approved: false`. After a lawyer checks them:
   ```bash
   python ingest.py --approve data/laws/criminal-code-en.json --articles "Art. 564,Art. 565,Art. 620"
   python ingest.py --approve data/laws/family-code-am.json --all
   ```
   Re-running `--pdf` on a new edition keeps the approval of every article whose text did not change.
4. Lawyer notes: copy `data/lawyer_notes.example.json` to `data/lawyer_notes.json`, write the notes and set `approved: true` on the reviewed ones. It is read directly; notes rank above law text.
5. `python ingest.py --warm` (or restart the service). Once any law text is in `data/laws/`, the starter summaries in `data/seed_articles.json` are left out automatically.

Until a lawyer has approved articles, a demo needs `RAG_INCLUDE_UNAPPROVED=true`.

## Test and tune

```bash
.venv/Scripts/python -m pytest          # unit tests (no model, no database)
.venv/Scripts/python eval.py --verbose  # test questions against retrieval, and a threshold sweep
```

`data/test_questions.json` is a starter set of 24 questions (en, am, om, ti). Grow it to 50 with lawyer-approved answers, run `eval.py` after every change, and set `RAG_THRESHOLD` to the best value it reports. Run it with `RAG_EMBEDDER=bge`: the `hash` embedder is only for tests and can't match by meaning or across languages.

## Optional: Neon instead of local files

Set `DATABASE_URL` (Neon connection string), run `python ingest.py --init` to create `law_chunks` from `schema.sql`, then the same `--pdf` / `--json` commands load into the database instead of `data/laws/`. Approve with `update law_chunks set approved = true where law_name = '…' and version = '…';`.
