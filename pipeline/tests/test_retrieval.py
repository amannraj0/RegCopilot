from regcopilot.answer import answer, build_prompt, extractive, sources_for, support, verify
from regcopilot.index import Index
from regcopilot.retrieve import Filters, number_matches, search


def ids(index, hits):
    return [index.docs[index.chunks[h.chunk].doc]["id"] for h in hits]


def test_keyword_query_finds_the_right_document(data_dir):
    idx = Index.load(data_dir)
    hits = search(idx, "notary public abroad certified copy FPI", k=3)
    assert ids(idx, hits)[0] == "rbi-n-13700"


def test_filters_restrict_results(data_dir):
    idx = Index.load(data_dir)
    hits = search(idx, "settlement guarantee fund coverage", k=5, filters=Filters(regulators=["RBI"]))
    assert all(idx.docs[idx.chunks[h.chunk].doc]["regulator"] == "RBI" for h in hits)
    hits = search(idx, "settlement guarantee fund coverage", k=5, filters=Filters(regulators=["SEBI"]))
    assert ids(idx, hits) and set(ids(idx, hits)) == {"sebi-c-100400"}


def test_circular_number_lookup(data_dir):
    idx = Index.load(data_dir)
    assert number_matches(idx, "what does RBI/2026-27/258 change?") == [idx.doc_by_id["rbi-n-13700"]]
    hits = search(idx, "RBI/2026-27/258", k=3)
    assert set(ids(idx, hits)) == {"rbi-n-13700"}


def test_ranking_is_deterministic_and_capped_per_document(data_dir):
    idx = Index.load(data_dir)
    a = [h.chunk for h in search(idx, "bank kyc directions", k=6)]
    b = [h.chunk for h in search(idx, "bank kyc directions", k=6)]
    assert a == b
    from collections import Counter

    assert max(Counter(ids(idx, search(idx, "bank kyc directions", k=8, per_doc=2))).values()) <= 2


def test_extractive_answer_quotes_and_cites(data_dir):
    idx = Index.load(data_dir)
    hits = search(idx, "Can a bank accept a copy certified by a notary public abroad for FPIs?", k=4)
    srcs = sources_for(idx, hits)
    text = extractive(idx, "Can a bank accept a copy certified by a notary public abroad for FPIs?", srcs)
    assert text.count("[") >= 1
    checks = verify(text, srcs)
    assert checks and all(c["ok"] for c in checks if c["cites"])  # verbatim quotes are fully supported


def test_verification_flags_unsupported_claims():
    srcs = [{"n": 1, "text": "The minimum ticket size shall be Rs 1 crore at issuance."}]
    good = verify("The minimum ticket size is Rs 1 crore at issuance [1].", srcs)
    bad = verify("Banks must report every transaction above Rs 50 lakh to the FIU daily [1].", srcs)
    assert good[0]["ok"] and not bad[0]["ok"]
    assert support("ticket size 1 crore", srcs[0]["text"]) == 1.0


def test_abstains_on_unrelated_question(data_dir, monkeypatch):
    for k in ("OPENAI_API_KEY", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    # The fixture model is random, so its cosines are meaningless: let keyword coverage alone decide.
    import regcopilot.answer as ans

    monkeypatch.setattr(ans, "MIN_DENSE_WITH_KEYWORDS", -1.0)
    idx = Index.load(data_dir)
    a = answer(idx, "zzzz qqqq wwww")
    assert a.mode == "abstain"
    a = answer(idx, "notary public abroad certified copy for foreign portfolio investors")
    assert a.mode == "extractive" and a.citations


def test_prompt_numbers_sources(data_dir):
    idx = Index.load(data_dir)
    srcs = sources_for(idx, search(idx, "kyc", k=2))
    p = build_prompt("What changed?", srcs)
    assert "[1] " in p and "Question: What changed?" in p
