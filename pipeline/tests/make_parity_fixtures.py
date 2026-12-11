"""Write engine/test/fixtures: a tiny built index plus the Python engine's outputs for the same inputs.
The TypeScript tests (engine/test/parity.test.ts) must reproduce every value. Run from pipeline/:
    python tests/make_parity_fixtures.py
"""

import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from conftest import make_data_dir, make_tiny_model

from regcopilot.answer import build_prompt, extractive, is_answerable, sources_for, verify
from regcopilot.embed import basic_tokens
from regcopilot.index import Index
from regcopilot.retrieve import Filters, number_matches, search
from regcopilot.text import keyword_tokens, sentences

OUT = Path(__file__).resolve().parents[2] / "engine" / "test" / "fixtures"

TEXTS = [
    "Know Your Customer (KYC) Directions, 2025 — amendments for FPIs.",
    "Banks shall obtain a certified copy; i.e. one attested by a Notary Public abroad. Rs. 1 crore applies.",
    "Café résumé naïve façade — Reserve Bank of India's 2026-27 circular No. 258.",
    "Securitisation notes: minimum ticket size is ₹1 crore (para 4.2). Clearing corporations review monthly.",
    "1. Short title. (a) These directions apply. (ii) Commencement: immediately; and 3) others?",
    "processes businesses analysis bus status series policies",
]
QUERIES = [
    "Can a bank accept a copy certified by a notary public abroad for FPIs?",
    "settlement guarantee fund coverage commodity derivatives",
    "What does RBI/2026-27/258 change?",
    "beneficial owner partnership firm",
    "money laundering aadhaar kyc",
    "zzzz qqqq",
]


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    tmp = OUT.parent / ".tmp-model"
    model = make_tiny_model(tmp)
    data = make_data_dir(OUT / "data", model, link=False)
    shutil.rmtree(tmp)
    shutil.rmtree(data / "corpus")
    idx = Index.load(data)
    expected: dict = {"texts": [], "queries": []}
    for t in TEXTS:
        expected["texts"].append(
            {
                "text": t,
                "keyword_tokens": keyword_tokens(t),
                "sentences": sentences(t),
                "basic_tokens": basic_tokens(t),
                "embedding": [round(float(x), 9) for x in idx.embedder.encode([t])[0]],
            }
        )
    for q in QUERIES:
        row: dict = {"query": q, "numbers": number_matches(idx, q)}
        for mode in ("hybrid", "bm25", "dense"):
            row[mode] = [[h.chunk, round(h.score, 12)] for h in search(idx, q, k=5, mode=mode)]
        row["hybrid_nommr"] = [h.chunk for h in search(idx, q, k=5, mmr=False)]
        row["sebi_only"] = [h.chunk for h in search(idx, q, k=5, filters=Filters(regulators=["SEBI"]))]
        hits = search(idx, q, k=6)
        srcs = sources_for(idx, hits)
        row["answerable"] = is_answerable(idx, q, hits)
        row["prompt"] = build_prompt(q, srcs)
        row["extractive"] = extractive(idx, q, srcs) if srcs else ""
        row["verify"] = verify(row["extractive"], srcs) if srcs else []
        expected["queries"].append(row)
    (OUT / "expected.json").write_text(json.dumps(expected, indent=1, ensure_ascii=False))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
