"""Run the test questions against retrieval and suggest a threshold.

  python eval.py                         # uses RAG_STORE / RAG_EMBEDDER from the environment
  python eval.py --questions data/test_questions.json --verbose

Retrieval only (no language model), so it is quick and free to run after every change.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from safeher_rag.api import build_answerer
from safeher_rag.config import DATA, load_settings
from safeher_rag.danger import signals_danger
from safeher_rag.store import rank


def matches(hit, want: str) -> bool:
    law, _, article = want.partition("|")
    return hit.chunk.law_name.startswith(law) and hit.chunk.article == article


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--questions", default=str(DATA / "test_questions.json"))
    p.add_argument("--verbose", action="store_true")
    args = p.parse_args()

    settings = load_settings()
    answerer = build_answerer(settings)
    cases = json.loads(Path(args.questions).read_text(encoding="utf-8"))

    # Raw hits once per question; thresholds are applied afterwards.
    rows = []
    for case in cases:
        if case["expect"] == "sos":
            rows.append((case, None))
            continue
        vector = answerer.embedder.embed([case["q"]])[0]
        rows.append((case, answerer.store.search(vector, case["q"], settings.top_k, settings.include_unapproved)))

    def score(threshold: float, show: bool = False) -> tuple[int, int]:
        ok = 0
        for case, hits in rows:
            want = case["expect"]
            if want == "sos":
                passed = signals_danger(case["q"])
                got = "sos" if passed else "no sos"
            else:
                ranked = rank(hits, threshold, settings.top_k)
                if want == "fallback":
                    passed = not ranked and not signals_danger(case["q"])
                else:
                    passed = not signals_danger(case["q"]) and any(matches(h, w) for h in ranked for w in want)
                got = ", ".join(f"{h.chunk.article}({h.score:.2f})" for h in ranked) or "fallback"
            ok += passed
            if show and (args.verbose or not passed):
                print(f"{'PASS' if passed else 'FAIL'}  [{case['lang']}] {case['q'][:60]!r} -> {got}")
        return ok, len(rows)

    sweep = [round(0.2 + 0.025 * i, 3) for i in range(25)]
    results = [(t, score(t)[0]) for t in sweep]
    best = max(results, key=lambda r: (r[1], -abs(r[0] - settings.threshold)))

    print(f"Embedder: {settings.embedder}  store: {settings.store}  questions: {len(rows)}")
    print("threshold  passed")
    for t, ok in results:
        mark = " <- current" if abs(t - settings.threshold) < 1e-9 else (" <- best" if t == best[0] else "")
        print(f"   {t:.3f}   {ok:>3}/{len(rows)}{mark}")
    print()
    ok, total = score(settings.threshold, show=True)
    print(f"\nAt RAG_THRESHOLD={settings.threshold}: {ok}/{total} passed. Best threshold: {best[0]} ({best[1]}/{total}).")


if __name__ == "__main__":
    main()
