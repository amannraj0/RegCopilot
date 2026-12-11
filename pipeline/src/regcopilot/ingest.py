"""Collect documents from RBI and SEBI into data/corpus/<id>.json and write an ingestion report.

Incremental by design: immutable pages (individual circulars, PDFs) are served from the HTTP cache on
re-runs, while listing pages and Master Directions (which RBI updates in place) are always re-fetched.
"""

from __future__ import annotations

import json
import logging
import time
import tomllib
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any

from .models import Document
from .sources import rbi, sebi
from .sources.http import FetchError, PoliteClient

log = logging.getLogger(__name__)


def save(doc: Document, corpus: Path) -> None:
    corpus.mkdir(parents=True, exist_ok=True)
    (corpus / f"{doc.id}.json").write_text(json.dumps(doc.to_dict(), ensure_ascii=False, separators=(",", ":")))


def load_corpus(corpus: Path) -> list[Document]:
    docs = [Document.from_dict(json.loads(p.read_text())) for p in sorted(corpus.glob("*.json"))]
    return sorted(docs, key=lambda d: (d.date, d.id), reverse=True)


def run(
    config_path: Path, corpus: Path, cache: Path, report_path: Path, only: set[str] | None = None
) -> dict[str, Any]:
    cfg = tomllib.loads(config_path.read_text())
    client = PoliteClient(cache_dir=cache, min_interval=1.0)
    t0 = time.time()
    counts: Counter[str] = Counter()
    errors: list[str] = []

    def keep(doc: Document) -> None:
        save(doc, corpus)
        counts[f"{doc.regulator}:{doc.kind}"] += 1

    def want(name: str) -> bool:
        return only is None or name in only

    try:
        if want("rbi-notifications"):
            try:
                newest = rbi.latest_notification_id(client)
                for doc in rbi.iter_notifications(client, newest, int(cfg["rbi"]["notifications"]["count"])):
                    keep(doc)
            except FetchError as e:
                errors.append(f"rbi notifications: {e}")
        if want("rbi-master-directions"):
            try:
                md = cfg["rbi"]["master_directions"]
                listed = rbi.list_master_directions(client, md["include"])[-int(md["max"]) :]
                counts["rbi:md_listed"] = len(listed)
                client_md = PoliteClient(cache_dir=None, min_interval=1.0)  # updated in place: never cached
                for doc in rbi.iter_master_directions(client_md, [i for i, _ in listed]):
                    keep(doc)
                client_md.close()
            except FetchError as e:
                errors.append(f"rbi master directions: {e}")
        for kind, key in (("circular", "circulars"), ("master_circular", "master_circulars")):
            if not want(f"sebi-{key.replace('_', '-')}"):
                continue
            try:
                c = cfg["sebi"][key]
                for doc in sebi.iter_circulars(client, kind, date.fromisoformat(c["since"]), int(c["max"])):
                    keep(doc)
            except FetchError as e:
                errors.append(f"sebi {key}: {e}")
    finally:
        client.close()

    docs = load_corpus(corpus)
    report = {
        "finished_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "seconds": round(time.time() - t0, 1),
        "fetched_this_run": dict(counts),
        "http": client.stats,
        "errors": errors,
        "corpus": {
            "documents": len(docs),
            "by_source": dict(Counter(f"{d.regulator}:{d.kind}" for d in docs)),
            "characters": sum(len(d.text) for d in docs),
            "newest": docs[0].date if docs else None,
            "oldest": min((d.date for d in docs if d.date), default=None),
        },
    }
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2))
    return report
