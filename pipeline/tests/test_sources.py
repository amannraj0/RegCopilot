from pathlib import Path

from regcopilot.sources import rbi, sebi
from regcopilot.text import para_number, parse_date, sentences

FIX = Path(__file__).parent / "fixtures"


def test_rbi_notification_parses_metadata_and_body():
    url = rbi.NOTIFICATION_URL.format(id=13700)
    doc = rbi.parse_page((FIX / "rbi_notification_13700.html").read_text(), url, "notification", "rbi-n-13700")
    assert doc is not None
    assert doc.number == "RBI/2026-27/258"
    assert doc.ref == "DOR.AML.REC.224/14.01.007/2026-27"
    assert doc.department == "Department of Regulation"
    assert doc.date == "2026-09-18"
    assert doc.title.startswith("Reserve Bank of India (Small Finance Banks – Know Your Customer) Amendment")
    assert doc.references == ["rbi-md-13109"]
    assert doc.pdf_url.endswith(".PDF")
    heads = [b.text for b in doc.blocks if b.kind != "p"]
    assert heads == ["3. Short Title and Commencement"]
    assert doc.blocks[1].para == "2"
    assert not doc.blocks[-1].text.startswith("(Veena")  # signature dropped
    assert any("Foreign Portfolio Investors" in b.text for b in doc.blocks)


def test_rbi_master_direction_keeps_structure():
    doc = rbi.parse_page((FIX / "rbi_md_13141_excerpt.html").read_text(), "u", "master_direction", "rbi-md-13141")
    assert doc is not None
    assert doc.title == "Reserve Bank of India (Commercial Banks – Know Your Customer) Directions, 2025"
    assert doc.number == "RBI/DOR/2025-26/169"
    assert doc.ref == "DOR.AML.REC.No.88/14.01.002/2025-26"
    kinds = [(b.kind, b.text[:20]) for b in doc.blocks if b.kind != "p"]
    assert kinds[:3] == [("h1", "Introduction"), ("h1", "Chapter I – Prelimin"), ("h2", "A. Short Title and C")]
    assert all("Table of Contents" not in b.text for b in doc.blocks)
    paras = [b.para for b in doc.blocks if b.para]
    assert paras == ["1", "2", "3", "4", "5"]


def test_missing_page_returns_none():
    assert rbi.parse_page("<html><body>Not found</body></html>", "u", "notification", "x") is None


def test_departments():
    assert rbi.department_for("DPSS.CO.PD.No.123/02.14.003/2025-26") == "Payment and Settlement Systems"
    assert rbi.department_for("CO.DPSS.POLC.No.S-123/02.14.003/2025-26") == "Payment and Settlement Systems"
    assert sebi.department_for("HO/47/16/14(1)2026-MRD-POD1/I/7115/2026") == "Market Regulation"
    assert sebi.department_for("SEBI/HO/IMD/IMD-PoD-1/P/CIR/2026/12") == "Investment Management"


def test_text_helpers():
    assert parse_date("Mar 16, 2026|") == "2026-03-16"
    assert parse_date("November 28, 2025") == "2025-11-28"
    assert para_number("16. The bank shall") == "16"
    assert para_number("4.2 Applicability of") == "4.2"
    assert para_number("2026 onwards the") is None
    s = sentences("The limit is Rs. 50,000 per day. It applies from April 1, 2027. See para 5(1)(v) i.e. the rule.")
    assert s == [
        "The limit is Rs. 50,000 per day.",
        "It applies from April 1, 2027.",
        "See para 5(1)(v) i.e. the rule.",
    ]
