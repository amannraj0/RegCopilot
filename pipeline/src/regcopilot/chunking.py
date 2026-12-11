"""Structure-aware chunking.

Regulatory text is organised as Chapter › Section › numbered paragraph › clauses (a), (b)… A chunk:
* never crosses a chapter or section heading,
* prefers to start at a numbered paragraph, so a citation can say "para 16",
* keeps a paragraph's clauses with the paragraph when they fit,
* splits a very long paragraph on sentence boundaries with one sentence of overlap,
* carries its heading trail (path), which is also used when embedding the chunk.
"""

from __future__ import annotations

from .models import Block, Chunk, Document
from .text import sentences

TARGET_WORDS = 170
MAX_WORDS = 260
BOUNDARY_WORDS = 110  # at a new numbered paragraph, start a new chunk once the current one has this many words


def _words(s: str) -> int:
    return len(s.split())


def chunk_document(doc: Document) -> list[Chunk]:
    chunks: list[Chunk] = []
    h1: str | None = None
    h2: str | None = None
    cur: list[str] = []
    cur_words = 0
    cur_para = ""
    last_para = ""

    def path() -> list[str]:
        return [h for h in (h1, h2) if h]

    def flush() -> None:
        nonlocal cur, cur_words, cur_para
        if cur:
            text = "\n".join(cur).strip()
            if text:
                chunks.append(Chunk(f"{doc.id}#{len(chunks)}", doc.id, len(chunks), path(), cur_para, text))
        cur, cur_words, cur_para = [], 0, ""

    def add(text: str, para: str) -> None:
        nonlocal cur_words, cur_para
        if not cur:
            cur_para = para
        cur.append(text)
        cur_words += _words(text)

    for b in doc.blocks:
        if b.kind in ("h1", "h2", "h3"):
            flush()
            if b.kind == "h1":
                h1, h2 = b.text, None
            else:
                h2 = b.text
            continue
        if b.para:
            last_para = b.para
        n = _words(b.text)
        if n > MAX_WORDS:
            flush()
            _split_long(b, last_para, add, flush)
            continue
        starts_new = bool(b.para) and cur_words >= BOUNDARY_WORDS
        if cur and (cur_words + n > MAX_WORDS or starts_new):
            flush()
        add(b.text, last_para)
    flush()
    return chunks


def _split_long(b: Block, para: str, add, flush) -> None:  # type: ignore[no-untyped-def]
    sents = sentences(b.text) or [b.text]
    window: list[str] = []
    words = 0
    for s in sents:
        w = _words(s)
        if window and words + w > TARGET_WORDS:
            add(" ".join(window), para)
            flush()
            window = window[-1:]  # one sentence of overlap keeps context across the split
            words = _words(window[0])
        window.append(s)
        words += w
    if window:
        add(" ".join(window), para)
        flush()


def embedding_text(doc_title: str, chunk: Chunk) -> str:
    trail = " › ".join(chunk.path)
    return f"{doc_title}\n{trail}\n{chunk.text}" if trail else f"{doc_title}\n{chunk.text}"
