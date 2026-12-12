<div align="center">

# RegCopilot

**Ask questions about Indian banking regulation and get answers that cite the exact paragraph, with every citation checked against its source.**

[![CI](https://github.com/amannraj0/RegCopilot/actions/workflows/ci.yml/badge.svg)](https://github.com/amannraj0/RegCopilot/actions/workflows/ci.yml)
[![Weekly refresh](https://github.com/amannraj0/RegCopilot/actions/workflows/ingest.yml/badge.svg)](https://github.com/amannraj0/RegCopilot/actions/workflows/ingest.yml)
[![CodeQL](https://github.com/amannraj0/RegCopilot/actions/workflows/codeql.yml/badge.svg)](https://github.com/amannraj0/RegCopilot/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**[Live demo → reg-copilot-eta.vercel.app](https://reg-copilot-eta.vercel.app)** · [How it works](https://reg-copilot-eta.vercel.app/how-it-works) · [Retrieval quality](https://reg-copilot-eta.vercel.app/quality)

<img src="docs/screenshots/demo.gif" alt="Asking a question: the answer appears with numbered citations, and hovering a citation highlights the exact sentence in the source circular" width="900">

</div>

---

## What it is

RegCopilot is a production-style **retrieval-augmented generation (RAG)** system over **451 Reserve Bank of India circulars and Master Directions** (about 9 million characters, 9,164 passages), refreshed every Monday.

You type a question like *"How many hours a day must a banking outlet provide services?"* and get:

1. a short answer in which **every sentence carries a citation** like <kbd>1</kbd>,
2. a **source pane** that opens the cited circular at the cited paragraph and **highlights the exact sentences** the answer relied on,
3. a **verification badge**: each cited sentence is checked against its passage, and weakly supported sentences are flagged,
4. an honest **"I couldn't find this"** when the library doesn't contain the answer, instead of a confident guess.

## Why build it

Compliance teams at banks and fintechs spend hours finding *which* circular says *what*. RBI alone issued more than 400 notifications in the last year, and in late 2025 it re-organised its rules into a new set of "Commercial Banks – … Directions". General chatbots answer from memory that is months old and can't point to a paragraph. A compliance answer is only useful if you can show where it came from, so this project is built around that.

## Results

Measured on a hand-written golden set of 48 questions with known answering documents, plus 8 off-topic questions ([`pipeline/eval/golden.yaml`](pipeline/eval/golden.yaml)). The evaluation re-runs on every weekly refresh and **blocks the update if recall drops below 0.85**.

| Retrieval method | Recall@1 | Recall@5 | MRR@10 | nDCG@10 | p50 latency |
|---|---:|---:|---:|---:|---:|
| Keyword (BM25) | 0.750 | **1.000** | **0.866** | **0.898** | 1.0 ms |
| Meaning (static embeddings) | 0.625 | 0.958 | 0.756 | 0.803 | 1.8 ms |
| Hybrid (RRF) | 0.729 | **1.000** | 0.840 | 0.873 | 2.4 ms |
| **Hybrid + MMR (shipped)** | 0.729 | **1.000** | 0.840 | 0.873 | 3.3 ms |

| Answering | Result |
|---|---:|
| Answered when the answer exists | 48 / 48 |
| Declined when it doesn't (off-topic questions) | 8 / 8 |
| TypeScript engine identical to the Python reference | 56 / 56 rankings |

**Being honest about these numbers:** I wrote the questions while reading the circulars, so they share vocabulary with the text, which favours keyword search. BM25 slightly beats hybrid on rank here. Hybrid is still shipped because real users paraphrase ("notary abroad" vs "certified by a notary public in the country of residence"), which is where the embedding side helps; [docs/EVALUATION.md](docs/EVALUATION.md) discusses this and what a fairer test set would look like.

## Screenshots

| Answer with highlighted source | Dark mode |
|---|---|
| ![Answer](docs/screenshots/ask.png) | ![Dark](docs/screenshots/ask-dark.png) |
| **Retrieval quality dashboard** | **Document reader** |
| ![Quality](docs/screenshots/quality.png) | ![Document](docs/screenshots/doc.png) |

## Architecture

```mermaid
flowchart LR
  subgraph weekly["Weekly · GitHub Actions"]
    A[rbi.org.in<br/>notifications + Master Directions] -->|polite crawler<br/>1 req/s, cache, retries| B[Parse into structure<br/>chapters · ¶ numbers · tables]
    B --> C[Chunk ~170 words<br/>never across headings]
    C --> D[BM25 index + int8 embeddings<br/>Model2Vec 256-d]
    D --> E{Golden-set eval<br/>recall ≥ 0.85?}
    E -->|yes| F[(commit data/ to Git)]
  end
  F -->|push triggers deploy| G
  subgraph netlify["Netlify"]
    G[React 19 SPA] -->|POST /api/ask| H[Function: TypeScript engine]
    H --> I[BM25 + dense → RRF → MMR<br/>6 passages, ≤3 per doc]
    I --> J{close enough?}
    J -->|no| K[abstain]
    J -->|yes| L[LLM via AI Gateway<br/>streamed over SSE]
    L -->|unavailable| M[extractive quotes]
    L --> N[verify each cited sentence]
    M --> N
  end
```

Key decisions (more in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)):

- **No vector database and no GPU.** 9k passages × 256 dimensions as int8 is 2.3 MB. A brute-force dot product over that takes about 2 ms, so the whole index ships *inside* the serverless function. That means zero infrastructure cost and zero cold network hops.
- **Static embeddings (Model2Vec, 8M params)** instead of a transformer at query time: encoding a query is a vocabulary lookup plus a mean, so it runs in plain TypeScript in under a millisecond.
- **Two engines, one behaviour.** Python builds and evaluates; TypeScript serves. A parity suite checks that tokenisation, embeddings (to 1e-7), BM25, RRF, MMR, abstention, extractive answers and verification are identical, and on the real index all 56 golden rankings match.
- **Data is versioned in Git.** Every refresh is a commit with a diff, a report ([`data/reports/ingest.json`](data/reports/ingest.json)) and an eval run, so you can see exactly when a circular entered the index.
- **Grounding is enforced, not hoped for.** The system prompt allows only numbered sources, an abstain gate sits in front of the model, every cited sentence is scored against its passage, and the answer falls back to verbatim quotes when no model is available.

## Features

- Streaming answers (server-sent events) with numbered citation chips; hover or tap a chip to open the source.
- Highlighter-style marking of the exact supporting sentences, with paragraph numbers in the margin.
- "Written answer" or "Quotes only" modes; quotes-only never calls a model.
- Filters for document type and issue date, plus "Ask about this document" to restrict search to one circular.
- Circular-number lookup: paste `RBI/2026-27/258` and search jumps to that circular.
- Library of every indexed document, a reader with a table of contents, and "referred to by" links between circulars.
- <kbd>Ctrl</kbd>/<kbd>⌘</kbd> <kbd>K</kbd> command palette, <kbd>/</kbd> to focus the question box, and dark mode.
- Responsive layout (the source opens as a bottom sheet on phones), keyboard accessible, and it respects reduced motion.
- Per-IP rate limiting, an answer cache, strict CSP and security headers.

## Tech stack

| Layer | Choices |
|---|---|
| Data pipeline | Python 3.12, httpx, BeautifulSoup + lxml, pypdf, NumPy, Model2Vec |
| Retrieval | BM25 (Lucene IDF), static embeddings (int8), Reciprocal Rank Fusion, Maximal Marginal Relevance |
| API | Netlify Functions (TypeScript, streaming `Response`), Netlify AI Gateway (Claude Haiku / GPT-4.1-mini with fallback) |
| Frontend | React 19, React Router, Vite 8, Tailwind CSS v4, Radix UI, cmdk, Public Sans + Source Serif 4 |
| Quality | pytest + Hypothesis, Vitest parity tests, ruff, mypy, CodeQL, Dependabot |
| Reference server | FastAPI (same routes, for local work and notebooks) |

## Run it locally

```bash
git clone https://github.com/amannraj0/RegCopilot && cd RegCopilot
npm install
npm run dev            # http://localhost:5173: the app plus the real API, against the committed index
```

The committed `data/` folder already contains the corpus, model and index. To rebuild it yourself:

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e "pipeline[dev,models]"
regcopilot ingest      # ~15 min, polite to rbi.org.in
regcopilot export-model
regcopilot build
regcopilot eval        # writes data/eval/report.json
regcopilot ask "Can a bank offer portfolio management services directly?"
```

Set `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` for written answers locally; without one you get quote-only answers. On Netlify the AI Gateway provides these automatically.

### Deploy

* **Live demo** runs on Vercel at [reg-copilot-eta.vercel.app](https://reg-copilot-eta.vercel.app) (quote-only answers). The Netlify project is set up too and goes live once its team credits reset.
* **Netlify**: import the repo; `netlify.toml` configures the build, the function and the bundled index. Netlify AI Gateway supplies model keys, so written answers work with no setup.
* **Vercel**: import the repo; `vercel.json` runs `npm run build:vercel`, which writes a [Build Output API](https://vercel.com/docs/build-output-api/v3) bundle (static app + one streaming Node function with the index, via [`deploy/vercel`](deploy/vercel)). Add `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` in the project settings for written answers; without one the app answers with verbatim quotes and says so.

Tests: `npm test` (TypeScript engine and parity) and `cd pipeline && pytest` (pipeline, retrieval and property tests).

## Project layout

```
pipeline/          Python: crawlers, parser, chunker, embeddings, index, retrieval, evaluation, FastAPI
  eval/golden.yaml   the evaluation questions
engine/            TypeScript port of the retrieval and answering engine (+ parity tests)
netlify/functions/ the /api/* function (search, ask with SSE, documents, stats, eval)
web/               React app
data/              corpus, model, index, reports, eval report (rebuilt weekly by CI)
docs/              architecture, evaluation, design notes, screenshots
```

## Limitations

- **SEBI is not in the live index yet.** The SEBI collector is implemented (circular listings plus PDF parsing), but sebi.gov.in answers GitHub's cloud runners with `530 BLOCKED`. I don't try to get around a site's block, so SEBI documents appear only when the pipeline runs from a network SEBI accepts. The UI adapts to whichever regulators are in the index.
- The library covers about the last 12 months of RBI notifications and the 2025–26 commercial-bank Master Directions, not RBI's whole archive.
- Verification checks word and number overlap, not meaning. It catches invented numbers and unsupported claims, but not every subtle misreading.
- **This is a research aid, not legal advice.** Always read the original circular before acting.

## Not affiliated

RegCopilot is an independent student project. It is not affiliated with or endorsed by the Reserve Bank of India or SEBI. All source documents link to their original pages on rbi.org.in.

## License

MIT © [Aman Raj](https://github.com/amannraj0)
