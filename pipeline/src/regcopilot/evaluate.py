"""Retrieval evaluation on a hand-written golden set.

For every question the golden set lists the document(s) that answer it. A ranking of chunks is turned
into a ranking of documents (first appearance), then scored with:
  recall@k  share of questions whose answer document is in the top k
  MRR@10    mean reciprocal rank of the first relevant document
  nDCG@10   rank-discounted gain, normalised by the ideal ranking
Unanswerable questions (answers not in the corpus) measure whether the system abstains instead of
inventing an answer.
"""

from __future__ import annotations

import json
import math
import statistics
import time
from pathlib import Path
from typing import Any

import numpy as np
import yaml

from .answer import is_answerable
from .index import Index
from .retrieve import Filters, search

MODES: dict[str, dict[str, Any]] = {
    "bm25": {"mode": "bm25", "mmr": False},
    "dense": {"mode": "dense", "mmr": False},
    "hybrid_no_mmr": {"mode": "hybrid", "mmr": False},
    "hybrid": {"mode": "hybrid", "mmr": True},
}


def doc_ranking(index: Index, chunk_ids: list[int]) -> list[str]:
    seen: list[str] = []
    for c in chunk_ids:
        d = index.docs[index.chunks[c].doc]["id"]
        if d not in seen:
            seen.append(d)
    return seen


def score(ranked: list[str], relevant: set[str]) -> dict[str, float]:
    first = next((i for i, d in enumerate(ranked[:10]) if d in relevant), None)
    dcg = sum(1 / math.log2(i + 2) for i, d in enumerate(ranked[:10]) if d in relevant)
    idcg = sum(1 / math.log2(i + 2) for i in range(min(len(relevant), 10)))
    return {
        "recall@1": float(any(d in relevant for d in ranked[:1])),
        "recall@5": float(any(d in relevant for d in ranked[:5])),
        "recall@10": float(any(d in relevant for d in ranked[:10])),
        "mrr@10": 0.0 if first is None else 1.0 / (first + 1),
        "ndcg@10": dcg / idcg if idcg else 0.0,
    }


def load_golden(path: Path) -> list[dict[str, Any]]:
    items = yaml.safe_load(path.read_text())
    for it in items:
        it.setdefault("answerable", True)
        it.setdefault("relevant", [])
        it.setdefault("filters", {})
    return items


def run_eval(data: Path, golden: Path, out: Path, compare: bool = False) -> dict[str, Any]:
    index = Index.load(data)
    items = load_golden(golden)
    known = {d["id"] for d in index.docs}
    answerable = [it for it in items if it["answerable"] and set(it["relevant"]) & known]
    unanswerable = [it for it in items if not it["answerable"]]
    summary: dict[str, Any] = {}
    per_question: list[dict[str, Any]] = []
    for name, opts in MODES.items():
        rows = []
        times = []
        for it in answerable:
            t0 = time.perf_counter()
            hits = search(
                index, it["question"], k=10, filters=Filters(**it["filters"]) if it["filters"] else None, **opts
            )
            times.append((time.perf_counter() - t0) * 1000)
            ranked = doc_ranking(index, [h.chunk for h in hits])
            s = score(ranked, set(it["relevant"]))
            rows.append(s)
            if name == "hybrid":
                per_question.append(
                    {
                        "id": it["id"],
                        "question": it["question"],
                        "relevant": it["relevant"],
                        "top": ranked[:5],
                        **{k: round(v, 3) for k, v in s.items()},
                    }
                )
        summary[name] = {k: round(statistics.fmean(r[k] for r in rows), 3) for k in rows[0]} if rows else {}
        summary[name]["p50_ms"] = round(statistics.median(times), 2) if times else 0
        summary[name]["p95_ms"] = round(float(np.percentile(times, 95)), 2) if times else 0

    # Abstention: should answer the answerable questions and decline the unanswerable ones.
    tp = sum(1 for it in answerable if is_answerable(index, it["question"], search(index, it["question"], k=6)))
    tn = sum(1 for it in unanswerable if not is_answerable(index, it["question"], search(index, it["question"], k=6)))
    summary["abstention"] = {
        "answered_when_answerable": round(tp / len(answerable), 3) if answerable else None,
        "declined_when_unanswerable": round(tn / len(unanswerable), 3) if unanswerable else None,
        "answerable_questions": len(answerable),
        "unanswerable_questions": len(unanswerable),
    }
    if compare:
        summary["comparison"] = _compare_models(index, answerable)
    report = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "index": index.manifest,
        "summary": summary,
        "questions": per_question,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2))
    return report


def _compare_models(index: Index, items: list[dict[str, Any]]) -> dict[str, Any]:
    """Score heavier sentence-transformer models dense-only, to show what the static model gives up."""
    from sentence_transformers import SentenceTransformer  # optional heavy dependency

    texts = [index.keyword_text(i) for i in range(len(index.chunks))]
    results: dict[str, Any] = {}
    for name, prefix in (("BAAI/bge-small-en-v1.5", "Represent this sentence for searching relevant passages: "),):
        t0 = time.time()
        model = SentenceTransformer(name, device="cpu")
        vecs = model.encode(texts, batch_size=64, normalize_embeddings=True, show_progress_bar=False)
        rows = []
        for it in items:
            qv = model.encode([prefix + it["question"]], normalize_embeddings=True)[0]
            order = np.argsort(-(vecs @ qv))[:60]
            rows.append(score(doc_ranking(index, [int(i) for i in order])[:10], set(it["relevant"])))
        results[name] = {k: round(statistics.fmean(r[k] for r in rows), 3) for k in rows[0]}
        results[name]["index_seconds"] = round(time.time() - t0, 1)
        results[name]["params"] = "33M"
    return results
