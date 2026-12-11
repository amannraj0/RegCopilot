"""Reference HTTP API (FastAPI). The production API is the TypeScript Netlify Function with the same
routes and response shapes; this one is for local development, notebooks and the parity tests."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field

from .answer import answer, sources_for
from .index import Index
from .retrieve import Filters, search


class FiltersIn(BaseModel):
    regulators: list[str] = Field(default_factory=list)
    kinds: list[str] = Field(default_factory=list)
    date_from: str = ""
    date_to: str = ""
    doc_ids: list[str] = Field(default_factory=list)


class SearchIn(BaseModel):
    query: str = Field(min_length=2, max_length=500)
    k: int = Field(8, ge=1, le=20)
    mode: str = Field("hybrid", pattern="^(hybrid|bm25|dense)$")
    filters: FiltersIn = Field(default_factory=FiltersIn)


class AskIn(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    filters: FiltersIn = Field(default_factory=FiltersIn)
    generate: bool = True


def create_app(data: Path) -> FastAPI:
    index = Index.load(data)
    app = FastAPI(title="RegCopilot API", version="1.0.0", docs_url="/api/docs-ui")

    @app.get("/api/health")
    def health() -> dict[str, Any]:
        return {
            "ok": True,
            "documents": len(index.docs),
            "chunks": len(index.chunks),
            "built_at": index.manifest["built_at"],
        }

    @app.get("/api/stats")
    def stats() -> dict[str, Any]:
        return index.manifest

    @app.get("/api/documents")
    def documents(
        regulator: str = "", kind: str = "", q: str = Query("", max_length=100), limit: int = 50, offset: int = 0
    ) -> dict[str, Any]:
        rows = [
            d
            for d in index.docs
            if (not regulator or d["regulator"] == regulator)
            and (not kind or d["kind"] == kind)
            and (not q or q.lower() in d["title"].lower() or q.lower() in d["number"].lower())
        ]
        return {"total": len(rows), "items": rows[offset : offset + limit]}

    @app.get("/api/documents/{doc_id}")
    def document(doc_id: str) -> dict[str, Any]:
        i = index.doc_by_id.get(doc_id)
        if i is None:
            raise HTTPException(404, "document not found")
        meta = index.docs[i]
        chunks = [
            {"chunk": n, "ord": c.ord, "path": c.path, "para": c.para, "text": c.text}
            for n, c in enumerate(index.chunks)
            if c.doc == i
        ]
        amended_by = [d["id"] for d in index.docs if doc_id in d.get("references", [])]
        return {**meta, "chunks": chunks, "amended_by": amended_by}

    @app.post("/api/search")
    def do_search(body: SearchIn) -> dict[str, Any]:
        t0 = time.perf_counter()
        hits = search(index, body.query, k=body.k, filters=Filters(**body.filters.model_dump()), mode=body.mode)  # type: ignore[arg-type]
        return {"results": sources_for(index, hits), "ms": round((time.perf_counter() - t0) * 1000, 2)}

    @app.post("/api/ask")
    def ask(body: AskIn) -> dict[str, Any]:
        t0 = time.perf_counter()
        a = answer(index, body.question, filters=Filters(**body.filters.model_dump()), use_llm=body.generate)
        return {
            "answer": a.text,
            "mode": a.mode,
            "model": a.model,
            "citations": a.citations,
            "verification": a.verification,
            "ms": round((time.perf_counter() - t0) * 1000, 1),
        }

    @app.get("/api/eval")
    def eval_report() -> Any:
        p = data / "eval" / "report.json"
        return json.loads(p.read_text()) if p.exists() else {}

    return app
