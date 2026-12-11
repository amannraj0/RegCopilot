"""Hybrid retrieval: BM25 + dense vectors, fused with Reciprocal Rank Fusion, diversified with MMR.

Every step is deterministic (ties break on chunk index) and mirrored in engine/src/search.ts, so the
Python reference and the TypeScript production engine return the same ranking for the same query.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal

import numpy as np

from .index import Index
from .text import keyword_tokens

Mode = Literal["hybrid", "bm25", "dense"]

RRF_K = 60
CANDIDATES = 100
MMR_LAMBDA = 0.75
PER_DOC = 3

# Circular numbers people paste: "RBI/2026-27/258", "DOR.AML.REC.224/...", "SEBI/HO/IMD/.../2026/12".
_NUMBER_QUERY = re.compile(
    r"\b(?:RBI/(?:[A-Z]+/)?\d{4}-\d{2}/\d+|[A-Z]{2,6}(?:\.[A-Z0-9]+){1,6}/[\d.\-]+/\d{4}-\d{2}|"
    r"SEBI/HO/[\w/\-()]+/\d{4}/\d+|HO/[\w/\-()]+/\d{4})\b",
    re.I,
)


@dataclass
class Filters:
    regulators: list[str] = field(default_factory=list)  # ["RBI"], ["SEBI"]
    kinds: list[str] = field(default_factory=list)  # notification, master_direction, circular, master_circular
    date_from: str = ""
    date_to: str = ""
    doc_ids: list[str] = field(default_factory=list)


@dataclass
class Hit:
    chunk: int
    score: float
    bm25_rank: int | None
    dense_rank: int | None


def allowed_mask(index: Index, f: Filters | None) -> np.ndarray:
    n = len(index.chunks)
    if f is None:
        return np.ones(n, dtype=bool)
    ok_doc = np.ones(len(index.docs), dtype=bool)
    for i, d in enumerate(index.docs):
        if (
            (f.regulators and d["regulator"] not in f.regulators)
            or (f.kinds and d["kind"] not in f.kinds)
            or (f.date_from and (d["date"] or "") < f.date_from)
            or (f.date_to and (d["date"] or "9999") > f.date_to)
            or (f.doc_ids and d["id"] not in f.doc_ids)
        ):
            ok_doc[i] = False
    doc_of = np.fromiter((c.doc for c in index.chunks), dtype=np.int64, count=n)
    return ok_doc[doc_of]


def number_matches(index: Index, query: str) -> list[int]:
    """Documents whose circular number or reference appears verbatim in the query."""
    wanted = {m.group(0).upper() for m in _NUMBER_QUERY.finditer(query)}
    if not wanted:
        return []
    hits = []
    for i, d in enumerate(index.docs):
        for field_ in (d.get("number", ""), d.get("ref", "")):
            if field_ and any(w in field_.upper() or field_.upper() in w for w in wanted):
                hits.append(i)
                break
    return hits


def _ranked(scores: np.ndarray, mask: np.ndarray, limit: int) -> list[int]:
    idx = np.flatnonzero(mask & (scores > 0))
    if idx.size == 0:
        return []
    # Sort by score descending, then chunk index ascending: a total order, identical in TypeScript.
    order = np.lexsort((idx, -scores[idx]))
    return [int(i) for i in idx[order][:limit]]


def search(
    index: Index,
    query: str,
    k: int = 8,
    filters: Filters | None = None,
    mode: Mode = "hybrid",
    mmr: bool = True,
    per_doc: int = PER_DOC,
) -> list[Hit]:
    mask = allowed_mask(index, filters)
    exact_docs = number_matches(index, query)
    if exact_docs:
        doc_of = np.fromiter((c.doc for c in index.chunks), dtype=np.int64, count=len(index.chunks))
        mask = mask & np.isin(doc_of, exact_docs)

    bm25_list: list[int] = []
    dense_list: list[int] = []
    if mode in ("hybrid", "bm25"):
        bm25_list = _ranked(index.bm25.scores(keyword_tokens(query)), mask, CANDIDATES)
    qv = index.embedder.encode([query])[0]
    if mode in ("hybrid", "dense") and qv.any():
        dense_scores = index.vectors @ qv
        dense_list = _ranked(dense_scores + 1e-12, mask, CANDIDATES)  # cosine can be ≤ 0; keep the top anyway
    if exact_docs and not bm25_list and not dense_list:
        bm25_list = [i for i in range(len(index.chunks)) if mask[i]][:CANDIDATES]

    fused: dict[int, float] = {}
    br = {c: r for r, c in enumerate(bm25_list)}
    dr = {c: r for r, c in enumerate(dense_list)}
    for c in set(br) | set(dr):
        s = 0.0
        if c in br:
            s += 1.0 / (RRF_K + br[c] + 1)
        if c in dr:
            s += 1.0 / (RRF_K + dr[c] + 1)
        fused[c] = s
    ranked = sorted(fused, key=lambda c: (-fused[c], c))
    if not ranked:
        return []
    picked = _mmr(index, ranked[: max(k * 4, 24)], fused, qv, k, per_doc) if mmr else _cap(index, ranked, k, per_doc)
    return [Hit(c, fused[c], br.get(c), dr.get(c)) for c in picked]


def _cap(index: Index, ranked: list[int], k: int, per_doc: int) -> list[int]:
    out: list[int] = []
    seen: dict[int, int] = {}
    for c in ranked:
        d = index.chunks[c].doc
        if seen.get(d, 0) >= per_doc:
            continue
        seen[d] = seen.get(d, 0) + 1
        out.append(c)
        if len(out) == k:
            break
    return out


def _mmr(index: Index, pool: list[int], fused: dict[int, float], qv: np.ndarray, k: int, per_doc: int) -> list[int]:
    """Maximal Marginal Relevance: trade relevance against similarity to what is already picked."""
    top = fused[pool[0]]
    rel = {c: fused[c] / top for c in pool}
    out: list[int] = []
    seen: dict[int, int] = {}
    while pool and len(out) < k:
        best, best_val = -1, -1e18
        for c in pool:
            if seen.get(index.chunks[c].doc, 0) >= per_doc:
                continue
            sim = max((float(index.vectors[c] @ index.vectors[o]) for o in out), default=0.0)
            val = MMR_LAMBDA * rel[c] - (1 - MMR_LAMBDA) * sim
            if val > best_val + 1e-12:
                best, best_val = c, val
        if best < 0:
            break
        out.append(best)
        d = index.chunks[best].doc
        seen[d] = seen.get(d, 0) + 1
        pool = [c for c in pool if c != best]
    return out
