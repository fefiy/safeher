"""Split law text into articles (English and Amharic proclamations)."""

from __future__ import annotations

import re
from dataclasses import dataclass

# "Article 564.- Violence against ..." / "Art. 564 ..." / "አንቀጽ 564." / "አንቀጽ ፭፻፷፬"
_HEADER = re.compile(
    r"^[ \t]*(?:Article|ARTICLE|Art\.|አንቀጽ|አንቀፅ)[ \t]+([0-9]+|[፩-፼]+)[ \t]*[.:]?[ \t]*[-–—.]*[ \t]*(.*)$",
    re.MULTILINE,
)

_ETHIOPIC = {
    "፩": 1, "፪": 2, "፫": 3, "፬": 4, "፭": 5, "፮": 6, "፯": 7, "፰": 8, "፱": 9,
    "፲": 10, "፳": 20, "፴": 30, "፵": 40, "፶": 50, "፷": 60, "፸": 70, "፹": 80, "፺": 90,
    "፻": 100, "፼": 10000,
}

MAX_CHUNK_CHARS = 1500


def ethiopic_to_int(text: str) -> int:
    """'፭፻፷፬' -> 564. Plain digits pass through."""
    if text.isascii() and text.isdigit():
        return int(text)
    total, group = 0, 0
    for ch in text:
        value = _ETHIOPIC.get(ch)
        if value is None:
            raise ValueError(f"not an Ethiopic numeral: {ch!r}")
        if value == 100:
            total += (group or 1) * 100
            group = 0
        elif value == 10000:
            total = (total + group or 1) * 10000
            group = 0
        else:
            group += value
    return total + group


@dataclass
class Article:
    number: int
    title: str
    content: str
    chunk_no: int = 0

    @property
    def label(self) -> str:
        return f"Art. {self.number}"


def clean_text(text: str) -> str:
    """Join hyphenated line breaks, drop page furniture, squeeze spaces."""
    text = text.replace("\r", "")
    text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)
    lines = []
    for line in text.split("\n"):
        stripped = line.strip()
        # Page numbers and the gazette running header on every page.
        if re.fullmatch(r"(page\s*)?\d{1,4}", stripped, re.IGNORECASE):
            continue
        if re.search(r"Federal Negarit Gazeta|ፌዴራል ነጋሪት ጋዜጣ", stripped) and len(stripped) < 120:
            continue
        lines.append(re.sub(r"[ \t]+", " ", stripped))
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def split_articles(text: str) -> list[Article]:
    """Articles in order. A header only counts if its number goes forward by a small
    step, so cross-references that happen to start a line ("Article 556 applies") are
    not mistaken for new articles."""
    text = clean_text(text)
    found: list[tuple[int, int, int, str]] = []  # (number, start, body_start, title)
    last = 0
    for m in _HEADER.finditer(text):
        try:
            number = ethiopic_to_int(m.group(1))
        except ValueError:
            continue
        if found and not (last < number <= last + 60):
            continue
        found.append((number, m.start(), m.end(), m.group(2).strip()))
        last = number

    articles: list[Article] = []
    for i, (number, _start, body_start, title) in enumerate(found):
        end = found[i + 1][1] if i + 1 < len(found) else len(text)
        body = text[body_start:end].strip()
        if not title:
            # Title on its own line right under "Article N."
            first, _, rest = body.partition("\n")
            if len(first) <= 160:
                title, body = first.strip(), rest.strip()
        for n, part in enumerate(_chunks(body)):
            articles.append(Article(number=number, title=title, content=part, chunk_no=n))
    return articles


def _chunks(body: str) -> list[str]:
    """Long articles are cut at paragraph breaks into pieces of at most MAX_CHUNK_CHARS."""
    if len(body) <= MAX_CHUNK_CHARS:
        return [body] if body else []
    parts, current = [], ""
    for para in re.split(r"\n\s*\n|\n(?=\(\d+\)|\d+\))", body):
        para = para.strip()
        if not para:
            continue
        if current and len(current) + len(para) + 1 > MAX_CHUNK_CHARS:
            parts.append(current)
            current = ""
        while len(para) > MAX_CHUNK_CHARS:
            parts.append(para[:MAX_CHUNK_CHARS])
            para = para[MAX_CHUNK_CHARS:]
        current = f"{current}\n{para}".strip()
    if current:
        parts.append(current)
    return parts
