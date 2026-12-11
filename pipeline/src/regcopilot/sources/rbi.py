"""Reserve Bank of India: notifications and Master Directions.

Both page types put the full text in one <table class="td">: the circular number and department
reference first, then the date, then the title (class="head"), then paragraphs. Master Directions add
centred chapter headings and section headings, which we keep as structure for chunking.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Iterator

from bs4 import BeautifulSoup, Tag

from ..models import Block, Document
from ..text import clean, para_number, parse_date
from .http import FetchError, PoliteClient

log = logging.getLogger(__name__)

BASE = "https://www.rbi.org.in"
NOTIFICATION_URL = BASE + "/scripts/NotificationUser.aspx?Id={id}&Mode=0"
MD_URL = BASE + "/scripts/BS_ViewMasDirections.aspx?id={id}"
MD_LIST_URL = BASE + "/Scripts/BS_ViewMasterDirections.aspx"
RSS_URL = BASE + "/notifications_rss.xml"

DEPARTMENTS = {
    "DOR": "Department of Regulation",
    "DPSS": "Payment and Settlement Systems",
    "FMRD": "Financial Markets Regulation",
    "FED": "Foreign Exchange",
    "DOS": "Department of Supervision",
    "DCM": "Currency Management",
    "DGBA": "Government and Bank Accounts",
    "FIDD": "Financial Inclusion and Development",
    "CEPD": "Consumer Education and Protection",
    "DOC": "Department of Communication",
    "IDMD": "Internal Debt Management",
    "DEPR": "Economic and Policy Research",
    "DCBR": "Co-operative Bank Regulation",
    "DNBR": "Non-Banking Regulation",
    "DBR": "Banking Regulation",
    "MPD": "Monetary Policy",
    "FMOD": "Financial Markets Operations",
}

_NUMBER = re.compile(r"\bRBI/(?:[A-Z]+/)?\d{4}-\d{2}/\d+\b")
_REF = re.compile(r"\b([A-Z][A-Za-z]*(?:\.[A-Za-z]+)*\.(?:No\.)?[\w.]*\d+/[\d.\-]+/\d{4}-\d{2})\b")
_MD_LINK = re.compile(r"BS_ViewMasDirections\.aspx\?id=(\d+)", re.I)
_NOTIF_LINK = re.compile(r"NotificationUser\.aspx\?Id=(\d+)", re.I)


def department_for(ref: str) -> str:
    head = re.split(r"[./]", ref.replace("CO.", ""), maxsplit=1)[0].upper()
    for code, name in DEPARTMENTS.items():
        if head == code or ref.upper().startswith(code + "."):
            return name
    for code, name in DEPARTMENTS.items():
        if f".{code}." in f".{ref.upper()}":
            return name
    return ""


def _table_text(table: Tag) -> list[str]:
    rows = []
    for tr in table.find_all("tr"):
        cells = [clean(td.get_text(" ")) for td in tr.find_all(["td", "th"])]
        cells = [c for c in cells if c]
        if cells:
            rows.append(" | ".join(cells))
    return rows


def parse_page(html: str | bytes, url: str, kind: str, doc_id: str) -> Document | None:
    """Parse an RBI notification or Master Direction page. Returns None for an empty/missing page."""
    soup = BeautifulSoup(html, "lxml")
    td = soup.select_one("table.td")
    if td is None:
        return None
    body = td.find("td") or td
    elements = [
        e for e in body.children if isinstance(e, Tag) and e.name in ("p", "table", "div", "ul", "ol", "h2", "h3")
    ]

    number = ref = date = title = ""
    blocks: list[Block] = []
    refs: list[str] = []
    seen_title = False
    for el in elements:
        if el.name == "table":
            # The Table of Contents is navigation, not content.
            if "Table of Contents" in el.get_text(" ")[:80]:
                continue
            for row in _table_text(el):
                blocks.append(Block("table", row))
            continue
        text = clean(el.get_text("\n" if el.find("br") else " "))
        if not text:
            continue
        flat = " ".join(text.split())
        if not number and _NUMBER.search(flat):
            number = _NUMBER.search(flat).group(0)  # type: ignore[union-attr]
            m = _REF.search(flat.replace(number, ""))
            ref = m.group(1) if m else ""
            continue
        if not date and el.get("align") == "right":
            d = parse_date(flat)
            if d:
                date = d
                continue
        if el.get("align") == "right" and "Previous Versions" in flat:
            continue
        is_head = "head" in (el.get("class") or []) or (
            el.find("span", class_="head") is not None
            and len(flat) < 200
            and el.get_text(strip=True) == el.find("span", class_="head").get_text(strip=True)  # type: ignore[union-attr]
        )
        if not seen_title and is_head:
            title = flat
            seen_title = True
            continue
        if is_head:
            centred = el.get("align") == "center"
            level = "h1" if centred or re.match(r"^(Chapter|Part|Annex|Appendix|Schedule)\b", flat, re.I) else "h2"
            blocks.append(Block(level, flat))  # type: ignore[arg-type]
            continue
        para = para_number(flat)
        blocks.append(Block("p", flat, para))
        for a in el.find_all("a", href=True):
            href = str(a["href"])
            if (m2 := _MD_LINK.search(href)) is not None:
                refs.append(f"rbi-md-{m2.group(1)}")
            elif (m3 := _NOTIF_LINK.search(href)) is not None:
                refs.append(f"rbi-n-{m3.group(1)}")

    if not title or not blocks:
        return None
    # Drop the signature line ("(Name) Chief General Manager") at the end of notifications.
    if blocks and re.match(r"^\([A-Z][^)]{2,60}\)\s", blocks[-1].text) and len(blocks[-1].text) < 120:
        blocks.pop()
    title = re.sub(r"\s*\(Updated as on [^)]*\)\s*$", "", title)
    pdf = ""
    for a in soup.select('a[href*="rdocs"]'):
        href = str(a.get("href") or "")
        if href.lower().endswith(".pdf") and "/notification/PDFs/" in href:
            pdf = href
            break
    return Document(
        id=doc_id,
        regulator="RBI",
        kind=kind,  # type: ignore[arg-type]
        title=title,
        date=date or "",
        url=url,
        number=number,
        ref=ref,
        department=department_for(ref),
        pdf_url=pdf,
        references=sorted({r for r in refs if r != doc_id}),
        blocks=blocks,
    )


def latest_notification_id(client: PoliteClient) -> int:
    xml = client.get(RSS_URL, use_cache=False).decode("utf-8", "replace")
    ids = [int(x) for x in _NOTIF_LINK.findall(xml)]
    if not ids:
        raise FetchError("no notification ids in RSS")
    return max(ids)


def iter_notifications(client: PoliteClient, newest: int, count: int) -> Iterator[Document]:
    misses = 0
    for nid in range(newest, newest - count, -1):
        url = NOTIFICATION_URL.format(id=nid)
        try:
            html = client.get(url)
        except FetchError as e:
            log.warning("skip notification %s: %s", nid, e)
            continue
        doc = parse_page(html, url, "notification", f"rbi-n-{nid}")
        if doc is None:
            misses += 1
            continue
        yield doc


def list_master_directions(client: PoliteClient, include: list[str]) -> list[tuple[int, str]]:
    html = client.get(MD_LIST_URL, use_cache=False)
    soup = BeautifulSoup(html, "lxml")
    found: dict[int, str] = {}
    for a in soup.select('a[href*="BS_ViewMasDirections.aspx?id="]'):
        m = _MD_LINK.search(str(a["href"]))
        title = " ".join(a.get_text(" ").split())
        if m and any(pat.lower() in title.lower() for pat in include):
            found[int(m.group(1))] = title
    return sorted(found.items())


def iter_master_directions(client: PoliteClient, ids: list[int]) -> Iterator[Document]:
    for mid in ids:
        url = MD_URL.format(id=mid)
        try:
            html = client.get(url)
        except FetchError as e:
            log.warning("skip master direction %s: %s", mid, e)
            continue
        doc = parse_page(html, url, "master_direction", f"rbi-md-{mid}")
        if doc is not None:
            yield doc
