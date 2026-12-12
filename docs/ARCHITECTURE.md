# Architecture

RegCopilot has two halves that never run at the same time:

* an **offline pipeline** (Python, GitHub Actions, weekly) that turns regulator web pages into a search index committed to Git, and
* an **online engine** (TypeScript, one Netlify Function) that answers questions from that index.

```
rbi.org.in ──► ingest ──► data/corpus/*.json ──► build ──► data/index/* ──► eval ──► git commit ──► Netlify deploy
                                                         data/model/*                           │
                                         browser ◄── SSE ◄── /api/ask (engine/src) ◄────────────┘
```

## 1. Ingestion (`pipeline/src/regcopilot/sources`, `ingest.py`)

| Source | How it's found | What's kept |
|---|---|---|
| RBI notifications | ids are sequential; the RSS feed gives the newest id, then the crawler walks backwards (`ingest.toml`: 420) | number, department reference, date, title, paragraphs, headings, tables, links to other circulars, PDF link |
| RBI Master Directions | the Master Directions listing page, filtered to "(Commercial Banks" | the same; the table of contents is dropped. Re-fetched every run because RBI edits them in place ("Updated as on …") |
| SEBI circulars, master circulars | the legal-section listing endpoint, then each circular page, then its PDF | implemented and tested, but sebi.gov.in blocks GitHub's runners (`530 BLOCKED`), so skipped in CI |

`PoliteClient` (`sources/http.py`) identifies itself honestly (`RegCopilotBot/1.0`), waits at least one second between requests to a host, retries 5xx with exponential backoff, treats 404/410 as final, and keeps a content-addressed disk cache (persisted across CI runs with `actions/cache`), so a weekly refresh only downloads new pages.

The corpus is plain JSON, one file per document, so every refresh is a readable Git diff.

## 2. Structure and chunking (`chunking.py`)

RBI pages are messy HTML, but they have real structure: centred chapter headings, `p.head` section headings, and numbered paragraphs ("23.", "4.2", "(iii)"). The parser keeps that structure as typed blocks, and the chunker uses it:

* target about 170 words, hard maximum 260;
* never cross a heading, and start a new chunk at each numbered paragraph;
* split very long paragraphs on sentence boundaries with one sentence of overlap;
* each chunk records its **path** (`Chapter VI › B. Customer Due Diligence`) and **paragraph number**, which the UI shows in the margin;
* the embedded text is `title + path + text`, so a passage about "the bank" still knows which Direction it belongs to.

RBI publishes each Master Direction twice under the same id (a frozen notification and a maintained page). `index.dedupe` keeps only the maintained Master Direction.

## 3. Index (`index.py`, `embed.py`)

| Artifact | Size | Notes |
|---|---:|---|
| `docs.json` | ~0.25 MB | metadata per document |
| `chunks.json.gz` | ~2.1 MB | `[doc, ord, path, para, text]` rows |
| `embeddings.i8` + `emb_scales.f32` | ~2.4 MB | 256-d vectors, per-row symmetric int8 quantisation |
| `model/` | ~7.6 MB | Model2Vec potion-base-8M exported to a vocab file + int8 matrix |

**Why static embeddings?** Model2Vec distils a sentence transformer into one vector per token. A query embedding is the mean of its token vectors: no attention and no GPU, under 1 ms in plain TypeScript. `export-model` re-implements the tokenizer (BERT basic tokenizer + WordPiece) and checks that our vectors match model2vec's own output (cosine > 0.995) before it writes anything.

**Why no vector database?** About 9,500 × 256 int8 values fit in about 2.4 MB. Exact brute-force search takes about 2 ms, which is faster than a network round trip to a hosted vector store, and is exact rather than approximate.

## 4. Retrieval (`retrieve.py` ⇄ `engine/src/search.ts`)

1. **Filters** (regulator, type, date, document) build a mask.
2. **Circular numbers** in the query (`RBI/2026-27/258`, `DOR.AML.REC.224/…`) restrict the search to that document.
3. **BM25** (k1 = 1.2, b = 0.75, Lucene IDF) over `title + path + text`, top 100.
4. **Dense**: dot product of the query vector with every chunk vector, top 100.
5. **Reciprocal Rank Fusion** (k = 60) merges the two lists without having to calibrate their scores against each other.
6. **Maximal Marginal Relevance** (λ = 0.75) picks 6 passages from the top 24 that are relevant but not near-duplicates, **at most 3 per document**, so one long Direction can't crowd out an amendment that changed it.

Ties break on chunk id and all arithmetic is float64, which makes results deterministic and identical across the two languages.

## 5. Answering (`answer.py` ⇄ `engine/src/answer.ts`, `llm.ts`)

* **Abstain gate.** If the best of the top 3 passages has cosine < 0.50 (or < 0.40 even with ≥ 70% keyword overlap), the answer is "I couldn't find this". The thresholds sit in the gap between the lowest answerable question (0.54) and the highest off-topic one (0.47) in the golden set.
* **Generation.** The question and 6 numbered passages go to the model with a strict system prompt: sources only, a citation on every factual sentence, exact numbers, prefer the latest circular. The Netlify AI Gateway injects the keys. The function tries each configured model in order and streams tokens back as server-sent events. A 25 s timeout and any failure fall back to…
* **Extractive mode.** Sentences in the passages are scored 0.6 × cosine + 0.4 × keyword coverage, de-duplicated (Jaccard > 0.6) and quoted verbatim with citations. "Quotes only" in the UI always uses this mode.
* **Verification.** Each answer sentence is compared with the passages it cites: the share of its content words and numbers that appear there. Under 0.5 is flagged in the UI with the score.

## 6. API (`netlify/functions/api.mts`)

| Route | |
|---|---|
| `POST /api/ask` | SSE stream: `sources` → `token`… → `done` (mode, model, verification, timings) |
| `POST /api/search` | ranked passages with their BM25 and dense ranks |
| `GET /api/documents`, `/api/documents/:id` | library listing, and a full document with "referred to by" and "refers to" |
| `GET /api/stats`, `/api/eval`, `/api/health` | index manifest, evaluation report, liveness |

The index is bundled with the function (`included_files`) and loaded once per warm instance (~650 ms cold, ~7 ms per search). Per-IP token buckets limit requests (asking with a model costs 3 tokens, quotes-only 1), finished answers are cached in an LRU, and read-only routes are cached at Netlify's CDN.

## 7. Parity between Python and TypeScript

`pipeline/tests/make_parity_fixtures.py` builds a tiny index and records the Python engine's outputs: tokens, sentences, embeddings, BM25 / dense / hybrid / MMR rankings with scores, filters, abstention, prompts, extractive answers and verification. `engine/test/parity.test.ts` must reproduce every value. CI regenerates the fixtures and fails if they drift from the committed ones.
