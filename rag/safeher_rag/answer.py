"""Turns a question into {type: sos | fallback | answer} (SPEC M7).

Citations are always built from the retrieved rows, never from model output, so the
app can only show articles that really are in the knowledge base.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Callable

import httpx

from .config import Settings
from .danger import signals_danger
from .embed import Embedder
from .store import Hit, Store, rank

LANGUAGE_NAME = {
    "en": "English",
    "am": "Amharic (አማርኛ)",
    "om": "Afaan Oromo",
    "ti": "Tigrinya (ትግርኛ)",
}

DISCLAIMER = {
    "en": "General information, not legal advice.",
    "am": "ይህ አጠቃላይ መረጃ ነው፤ የሕግ ምክር አይደለም።",
    "om": "Kun odeeffannoo waliigalaa ti, gorsa seeraa miti.",
    "ti": "እዚ ሓፈሻዊ ሓበሬታ እዩ፣ ሕጋዊ ምኽሪ ኣይኮነን።",
}

# Used when no language model is configured: the articles alone, with a short lead-in.
NO_MODEL_LEAD = {
    "en": "These parts of Ethiopian law are about your question:",
    "am": "ጥያቄሽን የሚመለከቱ የኢትዮጵያ ሕግ ክፍሎች እነዚህ ናቸው፦",
    "om": "Kutaaleen seera Itoophiyaa gaaffii kee ilaallatan kunniin:",
    "ti": "ሕቶኺ ዝምልከቱ ክፍልታት ሕጊ ኢትዮጵያ እዚኦም እዮም፦",
}

EXCERPT_CHARS = 320


@dataclass
class Citation:
    lawName: str
    article: str
    title: str
    excerpt: str


def system_prompt(lang: str) -> str:
    return f"""You explain Ethiopian law to women and girls who may be facing gender-based violence.
Answer ONLY in {LANGUAGE_NAME.get(lang, "English")}, in simple words and short sentences (at most 6 sentences).
Speak to her as a woman (feminine forms in Amharic and Tigrinya).

Strict rules:
1. Use ONLY the law extracts given below. Do not use any other knowledge of the law.
2. Name the law and the article for every legal point, e.g. "Criminal Code, Art. 564".
3. Never predict punishments, sentences, court outcomes or how long anything takes.
4. Never blame her and never tell her to stay with or reconcile with the abuser.
5. If the extracts do not answer her question, set "answerable" to false.
6. Where it helps, end with one practical next step: free legal aid, the police women and children unit, or a one-stop center.
7. Never ask for her name, phone number or address.

Reply as JSON: {{"answerable": true|false, "answer": "...", "used": [ids of the extracts you used]}}"""


def extracts_block(hits: list[Hit]) -> str:
    parts = []
    for h in hits:
        c = h.chunk
        kind = "Lawyer note" if c.source == "lawyer_note" else "Law"
        parts.append(f"[id={c.id}] {kind} — {c.law_name}, {c.article}: {c.title}\n{c.content}")
    return "\n\n".join(parts)


def citation(hit: Hit) -> Citation:
    c = hit.chunk
    excerpt = re.sub(r"\s+", " ", c.content).strip()
    if len(excerpt) > EXCERPT_CHARS:
        excerpt = excerpt[: EXCERPT_CHARS - 1].rsplit(" ", 1)[0] + "…"
    return Citation(lawName=c.law_name, article=c.article, title=c.title, excerpt=excerpt)


def with_disclaimer(text: str, lang: str) -> str:
    disclaimer = DISCLAIMER.get(lang, DISCLAIMER["en"])
    text = text.strip()
    if disclaimer in text or DISCLAIMER["en"] in text:
        return text
    return f"{text}\n\n{disclaimer}"


def unique_citations(hits: list[Hit]) -> list[Citation]:
    seen, out = set(), []
    for h in hits:
        key = (h.chunk.law_name, h.chunk.article)
        if key in seen:
            continue
        seen.add(key)
        out.append(citation(h))
    return out


LlmFn = Callable[[list[dict]], dict]


def groq_chat(settings: Settings) -> LlmFn | None:
    if not settings.groq_api_key:
        return None

    def call(messages: list[dict]) -> dict:
        reasoning = settings.groq_model.startswith("openai/gpt-oss")
        body = {
            "model": settings.groq_model,
            "messages": messages,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            **({"reasoning_effort": "low", "max_completion_tokens": 1400} if reasoning else {"max_tokens": 800}),
        }
        res = httpx.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {settings.groq_api_key}"},
            json=body,
            timeout=30,
        )
        res.raise_for_status()
        return json.loads(res.json()["choices"][0]["message"]["content"])

    return call


class Answerer:
    def __init__(self, settings: Settings, store: Store, embedder: Embedder, llm: LlmFn | None) -> None:
        self.settings = settings
        self.store = store
        self.embedder = embedder
        self.llm = llm

    def retrieve(self, text: str) -> list[Hit]:
        vector = self.embedder.embed([text])[0]
        hits = self.store.search(vector, text, self.settings.top_k, self.settings.include_unapproved)
        return rank(hits, self.settings.threshold, self.settings.top_k)

    def ask(self, text: str, lang: str) -> dict:
        lang = lang if lang in LANGUAGE_NAME else "en"
        if signals_danger(text):
            return {"type": "sos"}
        hits = self.retrieve(text)
        if not hits:
            return {"type": "fallback"}

        if self.llm is None:
            lines = [NO_MODEL_LEAD[lang]] + [f"• {h.chunk.law_name}, {h.chunk.article}: {h.chunk.title}" for h in hits[:3]]
            return self._answer("\n".join(lines), hits[:3], lang)

        try:
            out = self.llm(
                [
                    {"role": "system", "content": system_prompt(lang)},
                    {"role": "user", "content": f"Law extracts:\n\n{extracts_block(hits)}\n\nHer question:\n{text[:2000]}"},
                ]
            )
        except Exception:  # model down or bad JSON: still show her the articles
            lines = [NO_MODEL_LEAD[lang]] + [f"• {h.chunk.law_name}, {h.chunk.article}: {h.chunk.title}" for h in hits[:3]]
            return self._answer("\n".join(lines), hits[:3], lang)

        answer = str(out.get("answer") or "").strip()
        if out.get("answerable") is False or not answer:
            return {"type": "fallback"}
        used_ids = {str(i) for i in (out.get("used") or [])}
        used = [h for h in hits if str(h.chunk.id) in used_ids] or hits[:2]
        return self._answer(answer, used, lang)

    def _answer(self, text: str, hits: list[Hit], lang: str) -> dict:
        return {
            "type": "answer",
            "text": with_disclaimer(text, lang),
            "citations": [c.__dict__ for c in unique_citations(hits)],
        }
