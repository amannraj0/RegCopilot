"""Static embeddings (Model2Vec): a word-piece tokenizer plus a lookup table, mean-pooled.

Why static embeddings: they need no neural-network runtime, so the exact same model runs in Python and
inside a TypeScript serverless function in milliseconds, with no GPU and no ONNX. `export_model`
converts a Model2Vec model into a compact int8 format that both implementations read, and verifies
that this re-implementation reproduces Model2Vec's own output.
"""

from __future__ import annotations

import json
import unicodedata
from pathlib import Path

import numpy as np

MAX_TOKENS = 512


def _is_punct(ch: str) -> bool:
    cp = ord(ch)
    if 33 <= cp <= 47 or 58 <= cp <= 64 or 91 <= cp <= 96 or 123 <= cp <= 126:
        return True
    return unicodedata.category(ch).startswith("P")


def _is_cjk(cp: int) -> bool:
    return (
        0x4E00 <= cp <= 0x9FFF or 0x3400 <= cp <= 0x4DBF or 0x20000 <= cp <= 0x2A6DF or 0x2A700 <= cp <= 0x2B73F
        or 0x2B740 <= cp <= 0x2B81F or 0x2B820 <= cp <= 0x2CEAF or 0xF900 <= cp <= 0xFAFF or 0x2F800 <= cp <= 0x2FA1F
    )  # fmt: skip


def basic_tokens(text: str, lowercase: bool = True, strip_accents: bool = True) -> list[str]:
    """BERT's basic tokenizer: clean, lower-case, strip accents, split on whitespace and punctuation."""
    out = []
    for ch in text:
        cp = ord(ch)
        if cp == 0 or cp == 0xFFFD or (unicodedata.category(ch).startswith("C") and ch not in "\t\n\r"):
            continue
        if _is_cjk(cp):
            out.append(f" {ch} ")
        elif ch in "\t\n\r" or unicodedata.category(ch) == "Zs":
            out.append(" ")
        else:
            out.append(ch)
    words = "".join(out).split()
    tokens: list[str] = []
    for w in words:
        if lowercase:
            w = w.lower()
        if strip_accents:
            w = "".join(c for c in unicodedata.normalize("NFD", w) if unicodedata.category(c) != "Mn")
        cur = ""
        for ch in w:
            if _is_punct(ch):
                if cur:
                    tokens.append(cur)
                    cur = ""
                tokens.append(ch)
            else:
                cur += ch
        if cur:
            tokens.append(cur)
    return tokens


class StaticEmbedder:
    def __init__(self, model_dir: Path):
        cfg = json.loads((model_dir / "config.json").read_text())
        self.cfg = cfg
        self.dim: int = cfg["dim"]
        self.normalize: bool = cfg["normalize"]
        self.lowercase: bool = cfg["lowercase"]
        self.strip_accents: bool = cfg["strip_accents"]
        self.prefix: str = cfg["continuing_prefix"]
        self.max_chars: int = cfg["max_input_chars_per_word"]
        vocab = (model_dir / "vocab.txt").read_text(encoding="utf-8").split("\n")
        self.vocab = {t: i for i, t in enumerate(vocab) if t}
        self.unk_id = self.vocab.get(cfg["unk_token"], -1)
        q = np.fromfile(model_dir / "embeddings.i8", dtype=np.int8).reshape(len(vocab), self.dim)
        scales = np.fromfile(model_dir / "scales.f32", dtype=np.float32)
        self.matrix = (
            q.astype(np.float64) * scales.astype(np.float64)[:, None]
        )  # float64: same arithmetic as TypeScript

    def wordpiece(self, word: str) -> list[int]:
        if len(word) > self.max_chars:
            return [self.unk_id]
        ids: list[int] = []
        start = 0
        while start < len(word):
            end = len(word)
            found = -1
            while start < end:
                piece = word[start:end] if start == 0 else self.prefix + word[start:end]
                if piece in self.vocab:
                    found = self.vocab[piece]
                    break
                end -= 1
            if found < 0:
                return [self.unk_id]
            ids.append(found)
            start = end
        return ids

    def token_ids(self, text: str) -> list[int]:
        ids: list[int] = []
        for w in basic_tokens(text, self.lowercase, self.strip_accents):
            ids.extend(self.wordpiece(w))
        ids = [i for i in ids if i != self.unk_id and i >= 0]
        return ids[:MAX_TOKENS]

    def encode(self, texts: list[str]) -> np.ndarray:
        out = np.zeros((len(texts), self.dim), dtype=np.float64)
        for r, t in enumerate(texts):
            ids = self.token_ids(t)
            if not ids:
                continue
            v = self.matrix[ids].mean(axis=0)
            if self.normalize:
                n = float(np.linalg.norm(v))
                v = v / n if n > 0 else v
            out[r] = v
        return out


def quantize_rows(m: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Symmetric per-row int8 quantisation: row ≈ q * scale."""
    scale = np.abs(m).max(axis=1) / 127.0
    scale[scale == 0] = 1.0
    q = np.clip(np.rint(m / scale[:, None]), -127, 127).astype(np.int8)
    return q, scale.astype(np.float32)


CHECK_SENTENCES = [
    "What is the minimum ticket size for securitisation notes?",
    "Know Your Customer requirements for Foreign Portfolio Investors (FPIs)",
    "Can a bank obtain certified copies from a Notary Public abroad?",
    "Business Continuity Plan and Disaster Recovery of Market Infrastructure Institutions",
    "₹1 crore at the time of issuance; amortised value for trading.",
    "Résumé of the Banking Regulation Act, 1949 – section 35A powers",
    "DOR.AML.REC.224/14.01.007/2026-27",
    "",
]


def export_model(name: str, out: Path) -> None:
    """Export a Model2Vec model (requires the [models] extra) and verify this implementation against it."""
    from model2vec import StaticModel  # imported lazily: only the export step needs it

    model = StaticModel.from_pretrained(name)
    tok = json.loads(model.tokenizer.to_str())
    norm = tok.get("normalizer") or {}
    pre = tok.get("pre_tokenizer") or {}
    wp = tok["model"]
    assert wp["type"] == "WordPiece", f"unsupported tokenizer model {wp['type']}"
    assert norm.get("type") in ("BertNormalizer", None), f"unsupported normalizer {norm}"
    assert pre.get("type") in ("BertPreTokenizer", None), f"unsupported pre-tokenizer {pre}"
    vocab = sorted(wp["vocab"].items(), key=lambda kv: kv[1])
    assert [i for _, i in vocab] == list(range(len(vocab))), "vocabulary ids must be dense"
    emb = np.asarray(model.embedding, dtype=np.float32)
    assert emb.shape[0] == len(vocab)
    lowercase = bool(norm.get("lowercase", True))
    strip = norm.get("strip_accents")
    out.mkdir(parents=True, exist_ok=True)
    (out / "vocab.txt").write_text("\n".join(t for t, _ in vocab), encoding="utf-8")
    q, s = quantize_rows(emb)
    q.tofile(out / "embeddings.i8")
    s.tofile(out / "scales.f32")
    cfg = {
        "name": name,
        "dim": int(emb.shape[1]),
        "vocab_size": len(vocab),
        "normalize": bool(getattr(model, "normalize", True)),
        "lowercase": lowercase,
        "strip_accents": lowercase if strip is None else bool(strip),
        "unk_token": wp.get("unk_token", "[UNK]"),
        "continuing_prefix": wp.get("continuing_subword_prefix", "##"),
        "max_input_chars_per_word": int(wp.get("max_input_chars_per_word", 100)),
        "license": "MIT (Model2Vec / minishlab)",
    }
    (out / "config.json").write_text(json.dumps(cfg, indent=2))
    mine = StaticEmbedder(out).encode(CHECK_SENTENCES)
    ref = np.asarray(model.encode(CHECK_SENTENCES), dtype=np.float32)
    cos = []
    for a, b in zip(mine, ref, strict=True):
        na, nb = np.linalg.norm(a), np.linalg.norm(b)
        cos.append(1.0 if na == nb == 0 else float(a @ b / (na * nb)))
    (out / "check.json").write_text(
        json.dumps(
            {"sentences": CHECK_SENTENCES, "reference": ref.round(6).tolist(), "cosine_vs_reference": cos}, indent=1
        )
    )
    worst = min(cos)
    print(f"exported {name}: vocab={len(vocab)} dim={emb.shape[1]} min cosine vs model2vec={worst:.5f}")
    assert worst > 0.995, "re-implementation does not match Model2Vec"
