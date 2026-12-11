"""The document model shared by every stage of the pipeline.

A Document is one circular, notification or master direction. Its body is kept as an ordered list of
Blocks (headings, paragraphs, table rows) so that chunking can follow the regulator's own structure.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Literal

BlockKind = Literal["h1", "h2", "h3", "p", "table"]
Regulator = Literal["RBI", "SEBI"]
DocKind = Literal["notification", "master_direction", "circular", "master_circular"]


@dataclass
class Block:
    kind: BlockKind
    text: str
    para: str | None = None  # paragraph number as printed, e.g. "16" or "4.2"


@dataclass
class Document:
    id: str  # stable id, e.g. "rbi-n-13700", "rbi-md-13141", "sebi-c-100400"
    regulator: Regulator
    kind: DocKind
    title: str
    date: str  # ISO date, YYYY-MM-DD
    url: str
    number: str = ""  # e.g. "RBI/2026-27/258" or SEBI circular number
    ref: str = ""  # RBI department reference, e.g. "DOR.AML.REC.224/14.01.007/2026-27"
    department: str = ""
    pdf_url: str = ""
    references: list[str] = field(default_factory=list)  # ids of documents this one refers to / amends
    blocks: list[Block] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["blocks"] = [{k: v for k, v in b.items() if v is not None} for b in d["blocks"]]
        return d

    @staticmethod
    def from_dict(d: dict[str, Any]) -> Document:
        blocks = [Block(**b) for b in d.get("blocks", [])]
        rest = {k: v for k, v in d.items() if k != "blocks"}
        return Document(**rest, blocks=blocks)

    @property
    def text(self) -> str:
        return "\n".join(b.text for b in self.blocks)


@dataclass
class Chunk:
    id: str  # "<doc id>#<ordinal>"
    doc_id: str
    ord: int
    path: list[str]  # heading trail, e.g. ["Chapter VI – Customer Due Diligence", "A. CDD Procedure"]
    para: str  # first paragraph number covered, "" if none
    text: str
