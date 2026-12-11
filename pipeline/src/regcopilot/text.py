"""Text normalisation and the tokenizer used for keyword search.

The keyword tokenizer is deliberately simple and is re-implemented byte-for-byte in TypeScript
(engine/src/text.ts); tests/test_parity.py keeps the two in step.
"""

from __future__ import annotations

import re
import unicodedata
from datetime import datetime

_WS = re.compile(r"[ \t  -​  　]+")
_MULTI_NL = re.compile(r"\n{3,}")


def clean(text: str) -> str:
    """Normalise unicode, collapse whitespace, keep paragraph breaks."""
    text = unicodedata.normalize("NFKC", text).replace("\r", "")
    text = _WS.sub(" ", text)
    text = "\n".join(line.strip() for line in text.split("\n"))
    return _MULTI_NL.sub("\n\n", text).strip()


STOPWORDS = frozenset(
    [
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "been",
        "being",
        "by",
        "can",
        "could",
        "did",
        "do",
        "does",
        "for",
        "from",
        "had",
        "has",
        "have",
        "how",
        "i",
        "if",
        "in",
        "into",
        "is",
        "it",
        "its",
        "may",
        "might",
        "must",
        "no",
        "not",
        "of",
        "on",
        "or",
        "our",
        "shall",
        "should",
        "so",
        "such",
        "than",
        "that",
        "the",
        "their",
        "them",
        "then",
        "there",
        "these",
        "they",
        "this",
        "those",
        "to",
        "was",
        "were",
        "what",
        "when",
        "where",
        "which",
        "while",
        "who",
        "whom",
        "why",
        "will",
        "with",
        "would",
        "you",
        "your",
    ]
)

_TOKEN = re.compile(r"[a-z0-9]+")


def _stem(t: str) -> str:
    # A deliberately tiny stemmer: plurals only. Identical rules live in engine/src/text.ts.
    if len(t) > 4 and not t.isdigit():
        if t.endswith("ies"):
            return t[:-3] + "y"
        if t.endswith("s") and not t.endswith("ss") and not t.endswith("us") and not t.endswith("is"):
            return t[:-1]
    return t


def keyword_tokens(text: str) -> list[str]:
    folded = unicodedata.normalize("NFKD", text.lower())
    folded = "".join(c for c in folded if not unicodedata.combining(c))
    return [_stem(t) for t in _TOKEN.findall(folded) if t not in STOPWORDS]


_SENT_END = re.compile(r"(?<=[.;:?!])\s+(?=[(\"“‘A-Z0-9])")
_ABBREV = re.compile(r"(?:\b(?:No|Nos|Rs|viz|i\.e|e\.g|etc|Sr|Dr|Mr|Ms|Ltd|Pvt|Co|Govt|Dept|para|Para|Sec|vs|cf)\.)$")


def sentences(text: str) -> list[str]:
    """Split into sentences without breaking abbreviations like 'No.', 'Rs.', 'i.e.' or list markers."""
    out: list[str] = []
    for line in text.split("\n"):
        line = line.strip()
        if not line:
            continue
        parts = _SENT_END.split(line)
        buf = ""
        for p in parts:
            buf = f"{buf} {p}".strip() if buf else p
            if _ABBREV.search(buf) or re.fullmatch(r"\(?[0-9ivxa-z]{1,4}[.)]", buf):
                continue
            out.append(buf)
            buf = ""
        if buf:
            out.append(buf)
    return out


_DATE_FORMATS = ("%B %d, %Y", "%b %d, %Y", "%d %B %Y", "%d %b %Y", "%B %d,%Y")


def parse_date(s: str) -> str | None:
    s = re.sub(r"\s+", " ", s.strip().rstrip("|").strip())
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            continue
    return None


_PARA_NUM = re.compile(r"^(\d{1,3}(?:\.\d{1,3}){0,3})\.?\s+(?=\S)")


def para_number(text: str) -> str | None:
    """'16. The bank shall…' -> '16'; '4.2 Applicability…' -> '4.2'. Ignores years and amounts."""
    m = _PARA_NUM.match(text)
    if not m:
        return None
    num = m.group(1)
    head = num.split(".")[0]
    if len(head) > 3 or (num.isdigit() and int(num) > 400):
        return None
    if "." not in num and text[len(num) : len(num) + 1] != ".":
        return None  # a bare number like "2026 onwards" is not a paragraph number
    return num
