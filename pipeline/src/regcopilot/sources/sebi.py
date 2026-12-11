"""Securities and Exchange Board of India: circulars and master circulars.

The listing is paginated through a small form POST (25 items per page, newest first). Each circular
page shows the title, date and circular number, and embeds the PDF in an iframe; the text comes from
the PDF.
"""

from __future__ import annotations

import io
import logging
import re
from collections.abc import Iterator
from datetime import date

from bs4 import BeautifulSoup
from pypdf import PdfReader

from ..models import Block, Document
from ..text import clean, para_number, parse_date
from .http import FetchError, PoliteClient

log = logging.getLogger(__name__)

BASE = "https://www.sebi.gov.in"
LIST_URL = BASE + "/sebiweb/ajax/home/getnewslistinfo.jsp"
SECTIONS = {"circular": ("7", "Circulars"), "master_circular": ("6", "Master Circulars")}

DEPARTMENTS = {
    "MRD": "Market Regulation",
    "IMD": "Investment Management",
    "CFD": "Corporation Finance",
    "MIRSD": "Market Intermediaries Regulation and Supervision",
    "DDHS": "Debt and Hybrid Securities",
    "AFD": "Alternative Investment Funds",
    "CDMRD": "Commodity Derivatives Market Regulation",
    "ITD": "Information Technology",
    "OIAE": "Investor Assistance and Education",
    "EFD": "Enforcement",
    "DOS": "Department of Supervision",
    "LAD": "Legal Affairs",
}

_ITEM = re.compile(
    r"<td>([A-Z][a-z]{2} \d{2}, \d{4})</td>\s*<td>\s*<a href=['\"]([^'\"]+)['\"][^>]*>(.*?)</a>", re.S | re.I
)


def department_for(number: str) -> str:
    up = number.upper()
    for code, name in DEPARTMENTS.items():
        if re.search(rf"(?<![A-Z]){code}(?![A-Z])", up):
            return name
    return ""


def list_page(client: PoliteClient, kind: str, page: int) -> list[tuple[str, str, str]]:
    ssid, label = SECTIONS[kind]
    form = {
        "nextValue": "1", "next": "n", "search": "", "fromDate": "", "toDate": "", "fromYear": "", "toYear": "",
        "deptId": "", "sid": "1", "ssid": ssid, "smid": "0", "ssidhidden": ssid, "intmid": "-1",
        "sText": "Legal", "ssText": label, "smText": "", "doDirect": str(page),
    }  # fmt: skip
    html = client.get(LIST_URL, data=form, use_cache=False).decode("utf-8", "replace")
    out = []
    for d, href, title in _ITEM.findall(html):
        iso = parse_date(d)
        if iso:
            out.append((iso, href if href.startswith("http") else BASE + href, clean(re.sub(r"<[^>]+>", "", title))))
    return out


def list_since(client: PoliteClient, kind: str, since: date, max_items: int) -> list[tuple[str, str, str]]:
    items: list[tuple[str, str, str]] = []
    for page in range(0, 60):
        batch = list_page(client, kind, page)
        if not batch:
            break
        items.extend(i for i in batch if i[0] >= since.isoformat())
        if batch[-1][0] < since.isoformat() or len(items) >= max_items:
            break
    return items[:max_items]


def pdf_blocks(data: bytes) -> list[Block]:
    """Turn PDF text into paragraphs: join wrapped lines, start a new block at numbered paragraphs/headings."""
    reader = PdfReader(io.BytesIO(data))
    lines: list[str] = []
    for page in reader.pages:
        try:
            t = page.extract_text() or ""
        except Exception as e:
            log.warning("pdf page failed: %s", e)
            continue
        for raw in t.split("\n"):
            s = " ".join(raw.split())
            # Drop running headers/footers: page numbers and the SEBI address line.
            if not s or re.fullmatch(r"(Page\s*)?\d+(\s*(of|/)\s*\d+)?", s, re.I) or s.startswith("SEBI Bhavan"):
                continue
            lines.append(s)
    blocks: list[Block] = []
    buf: list[str] = []

    def flush() -> None:
        if buf:
            text = clean(" ".join(buf))
            if text:
                blocks.append(Block("p", text, para_number(text)))
            buf.clear()

    for s in lines:
        starts_para = bool(re.match(r"^(\d{1,3}(\.\d{1,3}){0,3}\.?|\([a-z0-9ivx]{1,4}\)|[a-z]\))\s+\S", s))
        is_heading = (len(s) < 90 and (s.isupper() and len(s) > 6)) or bool(
            re.match(r"^(Annex(ure)?|Appendix|Schedule|Chapter|Part)\b", s)
        )
        if is_heading:
            flush()
            blocks.append(Block("h2", s))
            continue
        if starts_para:
            flush()
        buf.append(s)
        if s.endswith((".", ":", ";")) and len(" ".join(buf)) > 600:
            flush()
    flush()
    return blocks


def fetch_circular(client: PoliteClient, kind: str, iso: str, url: str, title: str) -> Document | None:
    if url.lower().endswith(".pdf"):
        # Some list items link straight to a PDF with no circular page.
        import hashlib

        sid = "p" + hashlib.sha1(url.encode(), usedforsecurity=False).hexdigest()[:10]
        try:
            blocks = pdf_blocks(client.get(url))
        except FetchError as e:
            log.warning("pdf fetch failed %s: %s", url, e)
            return None
        if not blocks:
            return None
        head = " ".join(b.text for b in blocks[:6])
        nm0 = re.search(r"(?:Circular No\.?|No\.)\s*:?\s*([A-Z0-9][\w/().\-– ]{6,90}?\d{4})(?=\s|$)", head)
        number0 = nm0.group(1).strip() if nm0 else ""
        return Document(
            id=f"{'sebi-mc' if kind == 'master_circular' else 'sebi-c'}-{sid}",
            regulator="SEBI",
            kind=kind,  # type: ignore[arg-type]
            title=title,
            date=iso,
            url=url,
            number=number0,
            department=department_for(number0),
            pdf_url=url,
            blocks=blocks,
        )
    m = re.search(r"_(\d+)\.html", url)
    if not m:
        return None
    sid = m.group(1)
    html = client.get(url)
    soup = BeautifulSoup(html, "lxml")
    text = " ".join(soup.get_text(" ").split())
    number = ""
    nm = re.search(r"Circular No\.?:?\s*([A-Z0-9][\w/().\-– ]{6,90}?\d{4})(?=\s|$)", text)
    if nm:
        number = nm.group(1).strip()
    pdf = ""
    for f in soup.select("iframe[src]"):
        src = str(f["src"])
        if "file=" in src:
            pdf = src.split("file=", 1)[1]
            break
    if not pdf:
        a = soup.select_one('a[href$=".pdf"][href*="attachdocs"]')
        pdf = str(a["href"]) if a else ""
    if not pdf:
        log.warning("no pdf for %s", url)
        return None
    if pdf.startswith("/"):
        pdf = BASE + pdf
    try:
        blocks = pdf_blocks(client.get(pdf))
    except FetchError as e:
        log.warning("pdf fetch failed %s: %s", pdf, e)
        return None
    if not blocks:
        return None
    prefix = "sebi-mc" if kind == "master_circular" else "sebi-c"
    return Document(
        id=f"{prefix}-{sid}",
        regulator="SEBI",
        kind=kind,  # type: ignore[arg-type]
        title=title,
        date=iso,
        url=url,
        number=number,
        department=department_for(number),
        pdf_url=pdf,
        blocks=blocks,
    )


def iter_circulars(client: PoliteClient, kind: str, since: date, max_items: int) -> Iterator[Document]:
    for iso, url, title in list_since(client, kind, since, max_items):
        try:
            doc = fetch_circular(client, kind, iso, url, title)
        except FetchError as e:
            log.warning("skip %s: %s", url, e)
            continue
        if doc:
            yield doc
