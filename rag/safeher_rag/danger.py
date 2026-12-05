"""Immediate-danger words in en / am / om / ti.

Kept in step with DANGER in web/lib/server/guide.ts: a question that signals danger
right now gets {type: "sos"} instead of a legal answer.
"""

from __future__ import annotations

import re

_DANGER = [
    re.compile(
        r"\b(kill|killing|murder|knife|gun|weapon|strangl\w*|chok\w*|danger|right now|he is here|"
        r"coming back|locked me|can't escape|cannot escape)\b",
        re.IGNORECASE,
    ),
    re.compile(r"ይገድለኛል|ሊገድለኝ|ቢላ|ሽጉጥ|አደጋ ላይ|አሁን እየመጣ|ቆልፎብኛል|አንቆ"),
    re.compile(r"\b(na ajjeesa|ajjeesuuf|billaa|qawwee|balaa keessa|amma dhufaa)\b", re.IGNORECASE),
    re.compile(r"ክቐትለኒ|ይቐትለኒ|ካራ|ብረት|ኣብ ሓደጋ"),
]


def signals_danger(text: str) -> bool:
    return any(p.search(text) for p in _DANGER)
