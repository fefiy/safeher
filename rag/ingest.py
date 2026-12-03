"""Turn law PDFs into article chunks the service can search.

Local files (default, no database):
  python ingest.py --pdf laws/criminal-code-en.pdf --law "Criminal Code (Proclamation 414/2004)" --lang en --version 2004
      -> writes data/laws/criminal-code-en.json (one entry per article, approved = false)
  python ingest.py --pdf laws/family-code-am.pdf --law "የተሻሻለው የቤተሰብ ሕግ (አዋጅ 213/2000)" --lang am --version 2000 --ocr
  python ingest.py --pdf ... --dry-run                      # only print the articles found
  python ingest.py --approve data/laws/criminal-code-en.json --articles "Art. 564,Art. 565"
  python ingest.py --approve data/laws/criminal-code-en.json --all   # after a lawyer checked the whole file
  python ingest.py --warm                                   # embed everything now, so the service starts fast

Neon (optional, when DATABASE_URL is set):
  python ingest.py --init                                   # create the table and indexes
  python ingest.py --pdf ... / --json data/lawyer_notes.json   # load into law_chunks
  then: update law_chunks set approved = true where law_name = '...' and version = '...';
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from safeher_rag.articles import split_articles
from safeher_rag.config import ROOT, load_settings
from safeher_rag.embed import make_embedder
from safeher_rag.store import (
    Chunk,
    MemoryStore,
    PgStore,
    chunk_key,
    load_chunk_file,
    write_chunk_file,
)

BATCH = 32


def pdf_text(path: Path, ocr: bool, lang: str) -> str:
    import pymupdf

    pages = []
    with pymupdf.open(path) as doc:
        for page in doc:
            text = page.get_text("text")
            # Scanned page (almost no text layer): OCR it if asked.
            if ocr and len(text.strip()) < 40:
                text = ocr_page(page, lang)
            pages.append(text)
    return "\n".join(pages)


def ocr_page(page, lang: str) -> str:
    import io

    import pytesseract
    from PIL import Image

    pix = page.get_pixmap(dpi=300)
    image = Image.open(io.BytesIO(pix.tobytes("png")))
    return pytesseract.image_to_string(image, lang={"am": "amh", "ti": "tir"}.get(lang, "eng"))


def chunks_from_pdf(args) -> list[Chunk]:
    text = pdf_text(Path(args.pdf), args.ocr, args.lang)
    articles = split_articles(text)
    if not articles:
        sys.exit("No articles found. Check the PDF has a text layer, or pass --ocr.")
    return [
        Chunk(
            source="law",
            law_name=args.law,
            article=a.label,
            title=a.title,
            language=args.lang,
            content=a.content,
            version=args.version,
            approved=False,
            chunk_no=a.chunk_no,
        )
        for a in articles
    ]


def write_local(chunks: list[Chunk], out: Path) -> None:
    """Save chunks to a local file. Re-running on a new edition keeps the lawyer's approval
    for every article whose text did not change; changed articles need checking again."""
    old = {chunk_key(c): c for c in load_chunk_file(out)} if out.exists() else {}
    kept = 0
    for c in chunks:
        prev = old.get(chunk_key(c))
        if prev and prev.approved and prev.content == c.content and prev.title == c.title:
            c.approved = True
            kept += 1
    write_chunk_file(out, chunks)
    print(f"Wrote {len(chunks)} chunks to {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out}"
          + (f" ({kept} unchanged articles stay approved)" if kept else " (approved = false until a lawyer checks them)"))


def approve(path: Path, articles: str | None, everything: bool) -> None:
    chunks = load_chunk_file(path)
    if everything:
        wanted = None
    elif articles:
        wanted = {a.strip().lower() for a in articles.split(",") if a.strip()}
    else:
        sys.exit("Say what a lawyer checked: --articles \"Art. 564,Art. 565\" or --all.")
    changed = 0
    for c in chunks:
        if (wanted is None or c.article.lower() in wanted) and not c.approved:
            c.approved = True
            changed += 1
    found = {c.article.lower() for c in chunks}
    missing = sorted(wanted - found) if wanted else []
    write_chunk_file(path, chunks)
    print(f"Approved {changed} chunks in {path.name}." + (f" Not found: {', '.join(missing)}" if missing else ""))


def warm(settings) -> None:
    embedder = make_embedder(settings.embedder, settings.embed_model)
    store = MemoryStore.from_files(embedder, settings.memory_files, settings.cache_path)
    approved = sum(c.approved for c in store.chunks)
    print(f"{len(store.chunks)} chunks ready ({approved} approved) with {embedder.name}; cache: {settings.cache_path}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--init", action="store_true", help="create law_chunks from schema.sql")
    p.add_argument("--pdf", help="law PDF to split by article")
    p.add_argument("--law", help="law name shown in citations, e.g. 'Criminal Code (Proclamation 414/2004)'")
    p.add_argument("--lang", default="en", choices=["en", "am", "om", "ti"])
    p.add_argument("--version", default="", help="edition or year, e.g. 2004")
    p.add_argument("--ocr", action="store_true", help="OCR scanned pages (needs tesseract + the language pack)")
    p.add_argument("--json", help="JSON file of chunks (lawyer notes, seed summaries)")
    p.add_argument("--dry-run", action="store_true", help="print what would be loaded, load nothing")
    p.add_argument("--out", help="local JSON file to write (default with --pdf: data/laws/<pdf name>.json)")
    p.add_argument("--approve", help="local JSON file whose articles a lawyer has checked")
    p.add_argument("--articles", help='with --approve: comma-separated, e.g. "Art. 564,Art. 565"')
    p.add_argument("--all", action="store_true", help="with --approve: every article in the file")
    p.add_argument("--warm", action="store_true", help="embed all local files now and save the cache")
    args = p.parse_args()

    settings = load_settings()
    if args.approve:
        approve(Path(args.approve), args.articles, args.all)
        return
    if args.warm:
        warm(settings)
        return
    if args.init:
        if not settings.database_url:
            sys.exit("DATABASE_URL is not set.")
        import psycopg

        with psycopg.connect(settings.database_url, autocommit=True) as conn:
            conn.execute((ROOT / "schema.sql").read_text(encoding="utf-8"))
        print("law_chunks is ready.")
        if not (args.pdf or args.json):
            return

    if args.pdf:
        if not args.law:
            sys.exit("--law is required with --pdf")
        chunks = chunks_from_pdf(args)
    elif args.json:
        chunks = load_chunk_file(Path(args.json))
    else:
        p.print_help()
        return

    if args.dry_run:
        for c in chunks:
            print(f"{c.article:>10}  {c.title[:70]!r}  ({len(c.content)} chars)")
        print(f"{len(chunks)} chunks")
        return

    local = args.out or settings.store != "pg"
    if local:
        if args.json and not args.out:
            sys.exit(
                f"{args.json} is already a local file: the service reads it directly when it is in "
                "RAG_MEMORY_FILES (data/lawyer_notes.json and data/laws/ are by default). Nothing to do."
            )
        out = Path(args.out) if args.out else ROOT / "data" / "laws" / f"{Path(args.pdf).stem}.json"
        write_local(chunks, out if out.is_absolute() else Path.cwd() / out)
        print("Run `python ingest.py --warm` to embed it now, or restart the service.")
        return

    embedder = make_embedder(settings.embedder, settings.embed_model)
    store = PgStore(settings.database_url)
    done = 0
    for i in range(0, len(chunks), BATCH):
        batch = chunks[i : i + BATCH]
        for c, v in zip(batch, embedder.embed([c.embed_text() for c in batch])):
            c.embedding = v
        done += store.upsert(batch)
        print(f"{done}/{len(chunks)}", end="\r")
    print(f"Loaded {done} chunks with {embedder.name}.")


if __name__ == "__main__":
    main()
