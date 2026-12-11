"""Turning retrieved passages into an answer.

Two modes, chosen automatically:
* generative: a language model writes the answer from the numbered sources only, and every sentence is
  then checked against the passage it cites (citation verification);
* extractive: no model available (or it failed); the most relevant sentences are quoted verbatim, each
  with its citation. Both modes abstain when retrieval finds nothing relevant enough.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from typing import Any

import httpx
import numpy as np

from .index import Index
from .retrieve import Filters, Hit, search
from .text import keyword_tokens, sentences

# Abstain thresholds, calibrated on the unanswerable questions in the golden set (see docs/EVALUATION.md).
# On the golden set every answerable question has a top-3 cosine of at least 0.54 and every unanswerable one
# stays below 0.47, so 0.50 sits in the gap; strong keyword overlap can rescue a borderline match.
MIN_DENSE = 0.50
MIN_KEYWORD_COVERAGE = 0.70
MIN_DENSE_WITH_KEYWORDS = 0.40
SUPPORT_THRESHOLD = 0.5

SYSTEM_PROMPT = """You are RegCopilot, a research assistant for Indian financial regulation (RBI and SEBI).
Rules:
1. Answer ONLY from the numbered sources. Do not use outside knowledge.
2. Put a citation like [2] after every sentence that states a fact. Cite the most specific source.
3. If the sources do not answer the question, say "I couldn't find this in the indexed circulars." and stop.
4. Be exact with numbers, amounts, dates, paragraph numbers and who a rule applies to.
5. If sources disagree, prefer the most recent one and say which circular amends or supersedes the other.
6. Format: a direct answer in one or two sentences, then up to five short bullet points with the specifics.
7. This is research help, not legal advice. Do not add disclaimers; the interface shows one."""


@dataclass
class Answer:
    text: str
    mode: str  # "generative" | "extractive" | "abstain"
    citations: list[dict[str, Any]]
    verification: list[dict[str, Any]] = field(default_factory=list)
    model: str = ""


def sources_for(index: Index, hits: list[Hit]) -> list[dict[str, Any]]:
    out = []
    for n, h in enumerate(hits, 1):
        c = index.chunks[h.chunk]
        d = index.docs[c.doc]
        out.append(
            {
                "n": n,
                "chunk": h.chunk,
                "doc_id": d["id"],
                "title": d["title"],
                "regulator": d["regulator"],
                "kind": d["kind"],
                "number": d["number"],
                "date": d["date"],
                "url": d["url"],
                "path": c.path,
                "para": c.para,
                "text": c.text,
                "score": round(h.score, 6),
            }
        )
    return out


def is_answerable(index: Index, query: str, hits: list[Hit]) -> bool:
    """Abstain unless the top passages are semantically close or cover most of the query's keywords."""
    if not hits:
        return False
    qv = index.embedder.encode([query])[0]
    best_dense = max(float(index.vectors[h.chunk] @ qv) for h in hits[:3])
    q = set(keyword_tokens(query))
    if not q:
        return best_dense >= MIN_DENSE
    cover = max(len(q & set(keyword_tokens(index.keyword_text(h.chunk)))) / len(q) for h in hits[:3])
    return best_dense >= MIN_DENSE or (cover >= MIN_KEYWORD_COVERAGE and best_dense >= MIN_DENSE_WITH_KEYWORDS)


def build_prompt(question: str, sources: list[dict[str, Any]]) -> str:
    parts = [f"Question: {question}", "", "Sources:"]
    for s in sources:
        loc = " › ".join(p for p in (s["path"], f"para {s['para']}" if s["para"] else "") if p)
        parts.append(
            f"[{s['n']}] {s['title']} ({s['regulator']} {s['number'] or s['kind']}, {s['date']})"
            + (f" — {loc}" if loc else "")
        )
        parts.append(s["text"])
        parts.append("")
    return "\n".join(parts)


_CITE = re.compile(r"\[(\d{1,2})\]")


def support(sentence: str, source_text: str) -> float:
    """Share of the sentence's content words (and all its numbers) that appear in the source."""
    words = [t for t in keyword_tokens(_CITE.sub("", sentence)) if len(t) > 2 or t.isdigit()]
    if not words:
        return 1.0
    src = set(keyword_tokens(source_text))
    return sum(1 for w in words if w in src) / len(words)


def verify(text: str, sources: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_n = {s["n"]: s for s in sources}
    out: list[dict[str, Any]] = []
    for sent in sentences(text.replace("\n- ", "\n").replace("\n* ", "\n")):
        cites = [int(n) for n in _CITE.findall(sent) if int(n) in by_n]
        if not cites:
            out.append({"sentence": sent, "cites": [], "support": None, "ok": len(keyword_tokens(sent)) < 4})
            continue
        best = max(support(sent, by_n[n]["text"]) for n in cites)
        out.append({"sentence": sent, "cites": cites, "support": round(best, 3), "ok": best >= SUPPORT_THRESHOLD})
    return out


def extractive(index: Index, query: str, sources: list[dict[str, Any]], max_sentences: int = 5) -> str:
    qv = index.embedder.encode([query])[0]
    q = set(keyword_tokens(query))
    cands: list[tuple[float, int, int, str]] = []
    for s in sources:
        for pos, sent in enumerate(sentences(s["text"])):
            if len(sent.split()) < 6 or sent.rstrip().endswith(":"):  # too short, or a lead-in to a list/table
                continue
            v = index.embedder.encode([sent])[0]
            toks = set(keyword_tokens(sent))
            score = 0.6 * float(v @ qv) + 0.4 * (len(q & toks) / len(q) if q else 0.0) - 0.01 * (s["n"] - 1)
            cands.append((score, s["n"], pos, sent))
    cands.sort(key=lambda c: (-c[0], c[1], c[2]))
    picked: list[tuple[float, int, int, str]] = []
    for c in cands:
        toks = set(keyword_tokens(c[3]))
        if any(
            len(toks & set(keyword_tokens(p[3]))) / max(1, len(toks | set(keyword_tokens(p[3])))) > 0.6 for p in picked
        ):
            continue
        picked.append(c)
        if len(picked) == max_sentences:
            break
    picked.sort(key=lambda c: (c[1], c[2]))
    lines = [f"- {c[3]} [{c[1]}]" for c in picked]
    return "Here is what the most relevant circulars say:\n" + "\n".join(lines)


def _llm(prompt: str) -> tuple[str, str] | None:
    """Call an OpenAI-compatible or Anthropic endpoint if configured. Returns (text, model) or None."""
    timeout = httpx.Timeout(60.0)
    if os.environ.get("ANTHROPIC_API_KEY"):
        base = os.environ.get("ANTHROPIC_BASE_URL", "https://api.anthropic.com").rstrip("/")
        for model in os.environ.get("ANTHROPIC_MODELS", "claude-haiku-4-5,claude-3-5-haiku-latest").split(","):
            r = httpx.post(
                f"{base}/v1/messages",
                timeout=timeout,
                headers={"x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01"},
                json={
                    "model": model,
                    "max_tokens": 700,
                    "system": SYSTEM_PROMPT,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0,
                },
            )
            if r.status_code == 200:
                return "".join(b.get("text", "") for b in r.json()["content"]), model
    if os.environ.get("OPENAI_API_KEY"):
        base = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        for model in os.environ.get("OPENAI_MODELS", "gpt-5-mini,gpt-4.1-mini,gpt-4o-mini").split(","):
            r = httpx.post(
                f"{base}/chat/completions",
                timeout=timeout,
                headers={"Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}"},
                json={
                    "model": model,
                    "messages": [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": prompt}],
                },
            )
            if r.status_code == 200:
                return r.json()["choices"][0]["message"]["content"], model
    return None


def answer(index: Index, question: str, k: int = 6, filters: Filters | None = None, use_llm: bool = True) -> Answer:
    hits = search(index, question, k=k, filters=filters)
    sources = sources_for(index, hits)
    if not is_answerable(index, question, hits):
        return Answer(
            "I couldn't find this in the indexed circulars. Try different words, or widen the filters.",
            "abstain",
            sources,
        )
    if use_llm:
        try:
            res = _llm(build_prompt(question, sources))
        except httpx.HTTPError:
            res = None
        if res:
            text, model = res
            return Answer(text.strip(), "generative", sources, verify(text, sources), model)
    text = extractive(index, question, sources)
    return Answer(text, "extractive", sources, verify(text, sources))


def cosine(a: np.ndarray, b: np.ndarray) -> float:
    na, nb = float(np.linalg.norm(a)), float(np.linalg.norm(b))
    return 0.0 if na == 0 or nb == 0 else float(a @ b / (na * nb))
