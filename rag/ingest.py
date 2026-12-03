"""Load law texts and lawyer notes into law_chunks (Neon) with embeddings.

Examples:
  python ingest.py --init                                   # create the table and indexes
  python ingest.py --pdf laws/criminal-code-en.pdf --law "Criminal Code (Proclamation 414/2004)" --lang en --version 2004
  python ingest.py --pdf laws/family-code-am.pdf --law "የተሻሻለው የቤተሰብ ሕግ (አዋጅ 213/2000)" --lang am --version 2000 --ocr
  python ingest.py --json data/lawyer_notes.json            # lawyer notes / seed summaries
  python ingest.py --pdf ... --dry-run                      # only print the articles found

Law text from a PDF goes in with approved = false. A lawyer checks it, then:
  update law_chunks set approved = true where law_name = '...' and version = '...';
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from safeher_rag.articles import split_articles
from safeher_rag.config import ROOT, load_settings
from safeher_rag.embed import make_embedder
from safeher_rag.store import Chunk, PgStore, load_chunk_file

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
    args = p.parse_args()

    settings = load_settings()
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

    if not settings.database_url:
        sys.exit("DATABASE_URL is not set (Neon connection string).")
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
