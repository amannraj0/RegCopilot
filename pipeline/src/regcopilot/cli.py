"""Command line: regcopilot ingest | export-model | build | eval | serve | ask."""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from pathlib import Path

# The repository root: where the command is run from, unless REGCOPILOT_ROOT says otherwise.
ROOT = Path(os.environ.get("REGCOPILOT_ROOT", Path.cwd())).resolve()
DATA = ROOT / "data"


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="regcopilot", description=__doc__)
    p.add_argument("-v", "--verbose", action="store_true")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("ingest", help="collect circulars from RBI and SEBI")
    s.add_argument("--config", type=Path, default=ROOT / "pipeline" / "ingest.toml")
    s.add_argument(
        "--only", nargs="*", help="rbi-notifications rbi-master-directions sebi-circulars sebi-master-circulars"
    )
    s.add_argument("--cache", type=Path, default=ROOT / ".cache" / "http")

    s = sub.add_parser("export-model", help="export the static embedding model for Python and TypeScript")
    s.add_argument("--name", default="minishlab/potion-base-8M")

    sub.add_parser("build", help="chunk, embed and write the search index")

    s = sub.add_parser("eval", help="score retrieval on the golden set")
    s.add_argument("--golden", type=Path, default=ROOT / "pipeline" / "eval" / "golden.yaml")
    s.add_argument("--out", type=Path, default=DATA / "eval" / "report.json")
    s.add_argument("--min-recall", type=float, default=0.0, help="fail if hybrid recall@10 is below this")
    s.add_argument("--compare", action="store_true", help="also score a sentence-transformer model (needs [models])")

    s = sub.add_parser("ask", help="answer a question from the command line")
    s.add_argument("question")
    s.add_argument("-k", type=int, default=6)

    s = sub.add_parser("serve", help="run the reference HTTP API")
    s.add_argument("--port", type=int, default=8000)

    a = p.parse_args(argv)
    logging.basicConfig(
        level=logging.INFO if a.verbose or a.cmd == "ingest" else logging.WARNING,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    if a.cmd == "ingest":
        from .ingest import run

        report = run(
            a.config, DATA / "corpus", a.cache, DATA / "reports" / "ingest.json", set(a.only) if a.only else None
        )
        print(json.dumps(report, indent=2))
        return 0 if report["corpus"]["documents"] else 1
    if a.cmd == "export-model":
        from .embed import export_model

        export_model(a.name, DATA / "model")
        return 0
    if a.cmd == "build":
        from .index import build

        print(json.dumps(build(DATA), indent=2))
        return 0
    if a.cmd == "eval":
        from .evaluate import run_eval

        report = run_eval(DATA, a.golden, a.out, compare=a.compare)
        print(json.dumps(report["summary"], indent=2))
        recall = report["summary"]["hybrid"]["recall@10"]
        if recall < a.min_recall:
            print(f"hybrid recall@10 {recall:.3f} is below the gate {a.min_recall}", file=sys.stderr)
            return 1
        return 0
    if a.cmd == "ask":
        from .answer import answer
        from .index import Index

        idx = Index.load(DATA)
        res = answer(idx, a.question, k=a.k)
        print(res.text)
        for i, c in enumerate(res.citations, 1):
            print(f"[{i}] {c['title']} ({c['date']}) {c['url']}")
        return 0
    if a.cmd == "serve":
        import uvicorn

        from .api import create_app

        uvicorn.run(create_app(DATA), host="0.0.0.0", port=a.port)  # noqa: S104
        return 0
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
