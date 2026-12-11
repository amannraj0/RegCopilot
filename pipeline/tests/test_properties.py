"""Property-based tests: invariants that must hold for any input text."""

from hypothesis import given, settings
from hypothesis import strategies as st

from regcopilot.answer import support
from regcopilot.retrieve import _cap
from regcopilot.text import STOPWORDS, keyword_tokens, sentences

text = st.text(alphabet=st.characters(codec="utf-8", exclude_categories=("Cs",)), max_size=400)


@given(text)
def test_tokens_are_lowercase_ascii_and_never_stopwords(t):
    for tok in keyword_tokens(t):
        assert tok.isascii() and tok == tok.lower() and tok.isalnum()
        assert tok not in STOPWORDS


@given(text)
def test_sentences_keep_every_word(t):
    joined = " ".join(sentences(t)).split()
    assert joined == " ".join(line.strip() for line in t.split("\n") if line.strip()).split()


@given(st.lists(st.sampled_from(["bank", "kyc", "crore", "1", "2026", "deposit"]), min_size=1, max_size=12))
def test_a_sentence_fully_supports_itself(words):
    s = " ".join(words)
    assert support(s, s) == 1.0
    assert 0.0 <= support(s, "unrelated words only") <= 1.0


class _Chunk:
    def __init__(self, doc):
        self.doc = doc


class _Index:
    def __init__(self, docs):
        self.chunks = [_Chunk(d) for d in docs]


@settings(max_examples=200)
@given(st.lists(st.integers(0, 4), min_size=1, max_size=40), st.integers(1, 10), st.integers(1, 3))
def test_cap_respects_k_and_per_document_limit(docs, k, per_doc):
    idx = _Index(docs)
    out = _cap(idx, list(range(len(docs))), k, per_doc)  # type: ignore[arg-type]
    assert len(out) <= k and len(set(out)) == len(out)
    for d in set(docs):
        assert sum(1 for c in out if docs[c] == d) <= per_doc
