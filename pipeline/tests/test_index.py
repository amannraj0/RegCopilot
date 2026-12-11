import gzip
import json

import numpy as np

from regcopilot.chunking import MAX_WORDS, chunk_document
from regcopilot.embed import StaticEmbedder, basic_tokens
from regcopilot.index import Index
from regcopilot.models import Block, Document


def test_basic_tokenizer_matches_bert_rules():
    assert basic_tokens("Résumé of KYC (FPIs), ₹1 crore!") == [
        "resume",
        "of",
        "kyc",
        "(",
        "fpis",
        ")",
        ",",
        "₹1",
        "crore",
        "!",
    ]


def test_wordpiece_and_unknown_words(tiny_model):
    e = StaticEmbedder(tiny_model)
    assert e.token_ids("banks") == [e.vocab["banks"]]
    assert e.token_ids("notarys") == [e.vocab["notary"], e.vocab["##s"]]
    assert e.token_ids("zzzz") == []  # unknown words are dropped, as Model2Vec does
    v = e.encode(["bank notary", ""])
    assert abs(np.linalg.norm(v[0]) - 1) < 1e-9 and not v[1].any()


def test_chunks_follow_structure():
    blocks = [
        Block("h1", "Chapter I – Preliminary"),
        Block("p", "1. Short para.", "1"),
        Block("h2", "B. Applicability"),
        Block("p", "3. " + "word " * 120, "3"),
        Block("p", "(a) clause of para 3."),
        Block("p", "4. " + "next " * 120, "4"),
        Block("p", "5. " + "Long sentence here. " * 120, "5"),
    ]
    doc = Document("d", "RBI", "master_direction", "T", "2026-01-01", "u", blocks=blocks)
    chunks = chunk_document(doc)
    assert chunks[0].path == ["Chapter I – Preliminary"] and chunks[0].para == "1"
    assert chunks[1].path == ["Chapter I – Preliminary", "B. Applicability"]
    assert "(a) clause of para 3." in chunks[1].text and chunks[1].para == "3"  # clause stays with its paragraph
    assert chunks[2].para == "4"  # new numbered paragraph starts a new chunk
    long_parts = [c for c in chunks if c.para == "5"]
    assert len(long_parts) > 1 and all(len(c.text.split()) <= MAX_WORDS for c in long_parts)


def test_build_writes_consistent_artifacts(data_dir):
    m = json.loads((data_dir / "index" / "manifest.json").read_text())
    with gzip.open(data_dir / "index" / "chunks.json.gz", "rt") as f:
        rows = json.load(f)
    assert m["documents"] == 3 and m["chunks"] == len(rows)
    assert (data_dir / "index" / "embeddings.i8").stat().st_size == len(rows) * m["dim"]
    idx = Index.load(data_dir)
    assert idx.docs[0]["date"] >= idx.docs[-1]["date"]  # newest first
    norms = np.linalg.norm(idx.vectors, axis=1)
    assert np.all(np.abs(norms[norms > 0] - 1) < 0.02)  # int8 quantisation keeps vectors ~unit length
