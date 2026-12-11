"""Build and load the search index.

Artifacts in data/index/ (read by both this module and the TypeScript engine):
  manifest.json      counts, model, corpus hash, build time
  docs.json          document metadata (no body)
  chunks.json.gz     [[doc_index, ordinal, path, para, text], ...]
  embeddings.i8      N x dim int8 chunk vectors (L2-normalised before quantisation)
  emb_scales.f32     N float32 scales (vector ≈ q * scale)
Keyword (BM25) statistics are rebuilt from the chunk text at load time: it takes well under a second and
keeps one source of truth.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import math
import time
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from .chunking import chunk_document, embedding_text
from .embed import StaticEmbedder, quantize_rows
from .ingest import load_corpus
from .models import Document
from .text import keyword_tokens

INDEX_VERSION = 1
K1, B = 1.2, 0.75

DOC_FIELDS = ("id", "regulator", "kind", "title", "date", "url", "number", "ref", "department", "pdf_url", "references")


def dedupe(docs: list[Document]) -> list[Document]:
    """RBI publishes a Master Direction twice under one id: as a notification (frozen at issue) and as a
    Master Direction page (kept up to date). Keep only the Master Direction so answers cite one copy."""
    md_ids = {d.id.removeprefix("rbi-md-") for d in docs if d.id.startswith("rbi-md-")}
    return [d for d in docs if not (d.id.startswith("rbi-n-") and d.id.removeprefix("rbi-n-") in md_ids)]


def build(data: Path) -> dict[str, Any]:
    t0 = time.time()
    docs = dedupe(load_corpus(data / "corpus"))
    embedder = StaticEmbedder(data / "model")
    rows: list[list[Any]] = []
    texts: list[str] = []
    doc_meta = []
    for di, d in enumerate(docs):
        chunks = chunk_document(d)
        meta = {k: getattr(d, k) for k in DOC_FIELDS}
        meta["chunks"] = len(chunks)
        meta["words"] = sum(len(b.text.split()) for b in d.blocks)
        doc_meta.append(meta)
        for c in chunks:
            rows.append([di, c.ord, " › ".join(c.path), c.para, c.text])
            texts.append(embedding_text(d.title, c))
    vecs = embedder.encode(texts)
    q, scales = quantize_rows(vecs)
    out = data / "index"
    out.mkdir(parents=True, exist_ok=True)
    (out / "docs.json").write_text(json.dumps(doc_meta, ensure_ascii=False, separators=(",", ":")))
    with gzip.open(out / "chunks.json.gz", "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
    q.tofile(out / "embeddings.i8")
    scales.tofile(out / "emb_scales.f32")
    h = hashlib.sha256()
    for d in docs:
        h.update(f"{d.id}|{d.date}|{len(d.text)}\n".encode())
    manifest = {
        "version": INDEX_VERSION,
        "built_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "documents": len(docs),
        "chunks": len(rows),
        "dim": embedder.dim,
        "model": embedder.cfg["name"],
        "corpus_sha256": h.hexdigest(),
        "by_source": {
            f"{r}:{k}": sum(1 for d in docs if d.regulator == r and d.kind == k)
            for r, k in sorted({(d.regulator, d.kind) for d in docs})
        },
        "newest": max((d.date for d in docs if d.date), default=None),
        "oldest": min((d.date for d in docs if d.date), default=None),
        "seconds": round(time.time() - t0, 1),
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2))
    return manifest


@dataclass
class ChunkRow:
    doc: int
    ord: int
    path: str
    para: str
    text: str


class BM25:
    def __init__(self, token_lists: list[list[str]]):
        self.n = len(token_lists)
        self.lengths = np.array([len(t) for t in token_lists], dtype=np.float64)
        self.avgdl = float(self.lengths.mean()) if self.n else 0.0
        postings: dict[str, dict[int, int]] = defaultdict(dict)
        for i, toks in enumerate(token_lists):
            for t in toks:
                postings[t][i] = postings[t].get(i, 0) + 1
        self.postings = {
            t: (np.fromiter(p.keys(), dtype=np.int64), np.fromiter(p.values(), dtype=np.float64))
            for t, p in postings.items()
        }

    def idf(self, term: str) -> float:
        df = len(self.postings[term][0]) if term in self.postings else 0
        return math.log(1.0 + (self.n - df + 0.5) / (df + 0.5))

    def scores(self, query_tokens: list[str]) -> np.ndarray:
        s = np.zeros(self.n, dtype=np.float64)
        norm = K1 * (1.0 - B + B * self.lengths / (self.avgdl or 1.0))
        for t in dict.fromkeys(query_tokens):  # unique, in order
            if t not in self.postings:
                continue
            ids, tf = self.postings[t]
            s[ids] += self.idf(t) * tf * (K1 + 1.0) / (tf + norm[ids])
        return s


class Index:
    def __init__(self, data: Path):
        idx = data / "index"
        self.manifest = json.loads((idx / "manifest.json").read_text())
        self.docs: list[dict[str, Any]] = json.loads((idx / "docs.json").read_text())
        with gzip.open(idx / "chunks.json.gz", "rt", encoding="utf-8") as f:
            self.chunks = [ChunkRow(*r) for r in json.load(f)]
        dim = self.manifest["dim"]
        q = np.fromfile(idx / "embeddings.i8", dtype=np.int8).reshape(len(self.chunks), dim)
        sc = np.fromfile(idx / "emb_scales.f32", dtype=np.float32).astype(np.float64)
        self.vectors = q.astype(np.float64) * sc[:, None]
        self.embedder = StaticEmbedder(data / "model")
        self.bm25 = BM25([keyword_tokens(self.keyword_text(i)) for i in range(len(self.chunks))])
        self.doc_by_id = {d["id"]: i for i, d in enumerate(self.docs)}

    @classmethod
    def load(cls, data: Path) -> Index:
        return cls(data)

    def keyword_text(self, i: int) -> str:
        c = self.chunks[i]
        return f"{self.docs[c.doc]['title']}\n{c.path}\n{c.text}"
