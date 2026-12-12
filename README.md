<div align="center">

# 🏛️ RegCopilot

### Ask India’s banking rules a question. Get the answer **and the exact paragraph it came from.**

[![Live demo](https://img.shields.io/badge/▶_Live_demo-reg--copilot--eta.vercel.app-3a55f5?style=for-the-badge)](https://reg-copilot-eta.vercel.app)

[![CI](https://github.com/amannraj0/RegCopilot/actions/workflows/ci.yml/badge.svg)](https://github.com/amannraj0/RegCopilot/actions/workflows/ci.yml)
[![Weekly refresh](https://github.com/amannraj0/RegCopilot/actions/workflows/ingest.yml/badge.svg)](https://github.com/amannraj0/RegCopilot/actions/workflows/ingest.yml)
[![CodeQL](https://github.com/amannraj0/RegCopilot/actions/workflows/codeql.yml/badge.svg)](https://github.com/amannraj0/RegCopilot/actions/workflows/codeql.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

<img src="docs/screenshots/demo.gif" alt="Typing a question, getting a cited answer, and hovering each citation to see the exact sentence highlighted in the source circular" width="920">

*Ask in plain English → get an answer where every sentence has a numbered citation → hover a number to see the exact sentence highlighted in the real RBI document.*

</div>

---

## 📑 Contents

| If you are… | Start here |
|---|---|
| 👋 **Anyone** (no tech background needed) | [What is this, in one minute?](#what) · [Try it](#try) · [Screenshots](#screenshots) |
| 🧑‍💼 **A recruiter or interviewer** | [Why it matters](#why) · [Results](#results) · [Interview FAQ](#faq) · [Design decisions](#decisions) |
| 👩‍💻 **An engineer** | [How it works (engineer version)](#engineering) · [Concepts explained](#concepts) · [Project structure](#structure) · [Run it locally](#run) |

---

<a id="what"></a>

## 👋 What is this, in one minute?

**The problem.** Banks, fintechs and their lawyers in India must follow thousands of pages of rules from the **Reserve Bank of India (RBI)**. The rules change almost every week. Finding *which* document says *what* can take hours, and a wrong answer can mean a fine.

**Why not just ask ChatGPT?** A general chatbot answers from memory. That memory is months old, it can’t tell you *where* the rule is written, and when it doesn’t know, it often makes something up. In compliance, an answer you can’t prove is worthless.

**What RegCopilot does.** It works like a librarian who has read every RBI circular:

1. 📚 **It reads everything.** Every Monday, a robot downloads RBI’s new circulars and rules and adds them to the library. As of December 2026 that’s **480 documents**, split into **about 9,500 small passages**.
2. 🔎 **It finds the right paragraphs.** When you ask a question, it searches all of them in about **3 milliseconds** and picks the 6 most relevant.
3. ✍️ **It answers only from those paragraphs.** Every sentence of the answer gets a number like **[1]** pointing to the paragraph it came from.
4. ✅ **It checks its own work.** Each sentence is compared with the paragraph it cites. If a sentence isn’t backed up, it gets flagged. If the library has no answer, it says **“I couldn’t find this”** instead of guessing.

> **Example.** You ask: *“Can a commercial bank offer portfolio management services directly?”*
>
> RegCopilot answers: *“Banks shall offer portfolio management service (PMS) or similar scheme only through a group entity subject to prior approval of the Reserve Bank.”* **[1]**
>
> Then it opens **[1]**, the *Reserve Bank of India (Commercial Banks – Undertaking of Financial Services) Directions, 2025*, Chapter IV, ¶ 55, with that exact sentence **highlighted in yellow**.

---

<a id="try"></a>

## ▶️ Try it yourself

Open **[reg-copilot-eta.vercel.app](https://reg-copilot-eta.vercel.app)** and click any of these:

- [How many hours a day must a banking outlet provide services?](https://reg-copilot-eta.vercel.app/?q=How%20many%20hours%20a%20day%20must%20a%20banking%20outlet%20provide%20services%3F)
- [Can card issuers share cardholder transaction data with outsourcing partners?](https://reg-copilot-eta.vercel.app/?q=Can%20card%20issuers%20share%20cardholder%20transaction%20data%20with%20outsourcing%20partners%3F)
- [How many expatriates can a foreign bank branch employ without RBI approval?](https://reg-copilot-eta.vercel.app/?q=How%20many%20expatriates%20can%20a%20foreign%20bank%20branch%20employ%20without%20RBI%20approval%3F)
- [What is the best recipe for chicken biryani?](https://reg-copilot-eta.vercel.app/?q=What%20is%20the%20best%20recipe%20for%20chicken%20biryani%3F) ← a trick question. Watch it **refuse** instead of making something up.

**Things to try once you’re in:**
- Hover or tap a blue number like **1** to open the source with the sentence highlighted.
- Press <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> to search any circular by name or number.
- Open **Library** to browse every document, or **Quality** to see how accurate the search is.
- Switch between light and dark mode with the moon icon.

---

<a id="screenshots"></a>

## 📸 Screenshots

| Home page | Dark mode |
|---|---|
| ![Home page with animated hero and question box](docs/screenshots/home.png) | ![Home page in dark mode](docs/screenshots/home-dark.png) |
| **An answer, with the source highlighted** | **Same, in dark mode** |
| ![Answer on the left, highlighted source on the right](docs/screenshots/ask.png) | ![Answer view in dark mode](docs/screenshots/ask-dark.png) |
| **Quality dashboard (every test question, scored)** | **How it works (animated timeline)** |
| ![Quality dashboard with charts](docs/screenshots/quality.png) | ![How it works page](docs/screenshots/how.png) |
| **Library of all documents** | **Reading a full document** |
| ![Library page](docs/screenshots/library.png) | ![Document reader with paragraph numbers](docs/screenshots/doc.png) |

<p align="center">
  <img src="docs/screenshots/mobile.png" width="260" alt="Home page on a phone">&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-ask.png" width="260" alt="Answer on a phone">
  <br><em>Works on phones too. The source slides up as a bottom sheet.</em>
</p>

---

<a id="why"></a>

## 💡 Why this project matters

| | |
|---|---|
| **Real users, real problem** | Compliance teams at banks spend hours a week finding the right circular. This cuts it to seconds, and shows the proof. |
| **Trust is built in** | Most AI demos stop at “it gives an answer”. This one cites every sentence, checks the citations, and refuses when unsure. That is what you need to ship AI where mistakes are expensive. |
| **Measured, not guessed** | A fixed set of 56 test questions scores the search on every update. If quality drops, the update is blocked automatically. |
| **Production engineering** | Weekly automated data pipeline, two implementations (Python + TypeScript) proven identical by tests, CI, security scanning, rate limiting, caching, streaming, and zero-cost hosting. |

---

<a id="results"></a>

## 📊 Results: how well does it work?

I wrote **48 questions** whose answering document I know, plus **8 trick questions** that the library *cannot* answer (like “How do I reset my Gmail password?”). Every weekly refresh re-runs them all.

| What we measure | Result | In plain words |
|---|:---:|---|
| Right document in the top 5 | **100%** (48/48) | For every question, the document with the answer was among the first five results |
| Right document ranked **first** | **73%** | Most of the time it was the very first result |
| Trick questions declined | **100%** (8/8) | It never invented an answer to an off-topic question |
| Search time | **~3 ms** | Searching about 9,500 passages takes about three thousandths of a second |
| Python and TypeScript engines agree | **56/56** | The website gives exactly the same results as the reference implementation |

<details>
<summary><b>Detailed numbers for four search methods</b> (click to expand)</summary>

| Method | Recall@1 | Recall@5 | MRR@10 | nDCG@10 | Median latency |
|---|---:|---:|---:|---:|---:|
| Keyword only (BM25) | 0.750 | **1.000** | **0.866** | **0.898** | 1.0 ms |
| Meaning only (embeddings) | 0.625 | 0.958 | 0.756 | 0.803 | 1.8 ms |
| Hybrid (RRF fusion) | 0.729 | **1.000** | 0.840 | 0.873 | 2.4 ms |
| **Hybrid + diversity (shipped)** | 0.729 | **1.000** | 0.840 | 0.873 | 3.3 ms |

**An honest note:** keyword search slightly beats hybrid on *ranking* here. That’s because I wrote the test questions while reading the documents, so they share vocabulary with them, which favours keyword matching. Hybrid is still the right choice for real users, who paraphrase. The full discussion is in [docs/EVALUATION.md](docs/EVALUATION.md).
</details>

---

## 🧭 How it works: the simple version

```mermaid
flowchart LR
    A["📚 <b>1. Read</b><br/>Download RBI circulars<br/>every Monday"] --> B["✂️ <b>2. Split</b><br/>Cut them into<br/>~9,500 short passages"]
    B --> C["🔎 <b>3. Find</b><br/>Pick the 6 passages that<br/>best match your question"]
    C --> D["✍️ <b>4. Answer</b><br/>Write the answer from those<br/>6 only, citing each sentence"]
    D --> E["✅ <b>5. Check</b><br/>Verify every citation,<br/>flag anything unsupported"]
```

**An analogy.** Imagine a law library with nearly 500 thick books.
- Instead of reading whole books, a librarian has cut every book into **index cards**, one paragraph per card. Each card remembers which book, chapter and paragraph number it came from.
- When you ask a question, the librarian pulls **two kinds of cards**: ones that contain your exact words (like “FCNR(B)” or “Rs 50,000”), and ones that *mean* the same thing even if worded differently. The best six cards go on the desk.
- The librarian writes your answer **using only those six cards** and writes the card number after every sentence.
- Finally, a second person checks each sentence against its card. If the librarian found no relevant cards at all, they tell you “not in this library”.

---

<a id="engineering"></a>

## 🔧 How it works: the engineer version

### System architecture

```mermaid
flowchart TB
    subgraph CI["⏰ Offline pipeline: GitHub Actions, every Monday (Python)"]
        direction LR
        S1["rbi.org.in<br/>notifications + Master Directions"] -->|"polite crawler<br/>1 req/s, cache, retries"| S2["Parse HTML into structure<br/>chapters · ¶ numbers · tables"]
        S2 --> S3["Chunk ~170 words<br/>never across headings"]
        S3 --> S4["BM25 index +<br/>int8 static embeddings"]
        S4 --> S5{"Golden-set eval<br/>recall ≥ 0.85?"}
        S5 -->|pass| S6[("Commit data/ to Git")]
        S5 -->|fail| S7["❌ Block the update"]
    end
    S6 -->|push triggers deploy| W
    subgraph Serve["🌐 Online serving: one serverless function (TypeScript)"]
        direction LR
        W["React 19 app"] -->|"POST /api/ask"| F["Search engine<br/>(index bundled in the function)"]
        F --> G["BM25 + dense → RRF → MMR<br/>top 6, ≤3 per document"]
        G --> H{"Close enough?"}
        H -->|no| I["Abstain:<br/>“I couldn't find this”"]
        H -->|yes| J["LLM via AI Gateway,<br/>streamed token by token"]
        J -->|unavailable| K["Extractive quotes"]
        J --> L["Verify every cited sentence"]
        K --> L
    end
```

### What happens when you press Enter

```mermaid
sequenceDiagram
    autonumber
    actor U as You
    participant B as Browser (React)
    participant F as API function
    participant L as Language model
    U->>B: Types a question, presses Enter
    B->>F: POST /api/ask (streaming)
    F->>F: Tokenise and embed the query (< 1 ms)
    F->>F: BM25 + dense search over ~9,500 passages, RRF fusion, MMR diversity (~3 ms)
    F-->>B: event: sources (6 passages with chapter + ¶)
    alt passages not relevant enough
        F-->>B: event: token "I couldn't find this…"
    else relevant
        F->>L: strict prompt: answer ONLY from these 6, cite every sentence
        L-->>F: tokens…
        F-->>B: event: token (streamed as they arrive)
    end
    F->>F: Verify each sentence against its cited passage
    F-->>B: event: done (mode, model, verification report)
    B->>U: Answer with citation chips + highlighted source
```

### The pipeline, stage by stage

| Stage | Code | What it does |
|---|---|---|
| **Collect** | [`pipeline/src/regcopilot/sources`](pipeline/src/regcopilot/sources) | Polite HTTP client (honest user-agent, 1 req/s per host, exponential backoff, on-disk cache). Walks RBI notification ids back from the RSS feed; re-fetches Master Directions weekly because RBI edits them in place. |
| **Structure** | `sources/rbi.py` | Turns messy HTML into typed blocks: headings, numbered paragraphs, tables. Extracts circular number, department, date and cross-references. Drops tables of contents and signatures. |
| **Chunk** | `chunking.py` | ~170-word passages that never cross a heading, start a new chunk at each numbered paragraph, and keep their path (`Chapter VI › B. Customer Due Diligence`) and ¶ number. |
| **Embed** | `embed.py` | Model2Vec *potion-base-8M* static embeddings (256-d, int8). The tokenizer is re-implemented and verified against the reference library (cosine > 0.995) before export. |
| **Index** | `index.py` | Writes docs, gzipped chunks, quantised vectors and a manifest. Removes duplicate copies of Master Directions. |
| **Evaluate** | `evaluate.py` | Recall@k, MRR, nDCG for four methods, plus abstention. Blocks the refresh if recall drops. |
| **Search** | `retrieve.py` ⇄ [`engine/src/search.ts`](engine/src/search.ts) | BM25 (k1 = 1.2, b = 0.75) + dense dot product → Reciprocal Rank Fusion (k = 60) → MMR (λ = 0.75), max 3 passages per document, circular-number lookup. |
| **Answer** | `answer.py` ⇄ [`engine/src/answer.ts`](engine/src/answer.ts), [`llm.ts`](engine/src/llm.ts) | Calibrated abstain gate → strict-source prompt with a model fallback chain → streamed over SSE → extractive fallback → per-sentence citation check. |
| **Serve** | [`netlify/functions/api.mts`](netlify/functions/api.mts) | `/api/ask`, `/api/search`, `/api/documents`, `/api/stats`, `/api/eval`. Per-IP rate limits, LRU answer cache, CDN caching, strict security headers. |
| **UI** | [`web/src`](web/src) | React 19, Tailwind v4, Motion animations, Radix UI, ⌘K palette, dark mode, responsive, keyboard-accessible, respects reduced motion. |

More detail: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** · **[docs/EVALUATION.md](docs/EVALUATION.md)** · **[docs/DESIGN.md](docs/DESIGN.md)**

---

<a id="concepts"></a>

## 📖 The key ideas, explained simply

<details>
<summary><b>RAG (Retrieval-Augmented Generation)</b></summary>

Instead of letting an AI answer from memory, you first **retrieve** the relevant documents and give them to the AI, which then **generates** an answer from them. It’s an open-book exam instead of a closed-book one. This is the core pattern behind most serious AI products today.
</details>

<details>
<summary><b>Chunking</b></summary>

Documents are too long to search or hand to an AI whole, so they’re cut into short passages (“chunks”). The trick is cutting them *in sensible places*. RegCopilot never cuts across a heading and starts a new chunk at each numbered paragraph, so a citation always points to a meaningful piece of text.
</details>

<details>
<summary><b>BM25 (keyword search)</b></summary>

The classic search-engine formula. It scores a passage higher when it contains your words, especially **rare** words (“FCNR(B)” counts far more than “bank”), and it doesn’t over-reward long passages. Great for exact terms, amounts and defined names.
</details>

<details>
<summary><b>Embeddings (meaning search)</b></summary>

An embedding turns text into a list of 256 numbers so that texts with **similar meaning** end up close together, even with different words (“notary abroad” ≈ “certified by a notary public in the country of residence”). RegCopilot uses a *static* embedding model: effectively a lookup table, so it needs no GPU and runs in under a millisecond.
</details>

<details>
<summary><b>RRF (Reciprocal Rank Fusion)</b></summary>

How do you combine two ranked lists whose scores aren’t comparable? RRF ignores the scores and uses only the **positions**: each passage gets `1/(60 + rank)` from each list, and the totals are added up. Passages that rank well in *both* lists rise to the top.
</details>

<details>
<summary><b>MMR (Maximal Marginal Relevance)</b></summary>

If the top five results all say the same thing, the AI learns nothing new from results 2–5. MMR picks passages one at a time, each time preferring one that is relevant **and** different from those already picked. RegCopilot also caps it at 3 passages per document.
</details>

<details>
<summary><b>Abstention</b></summary>

Knowing when *not* to answer. If even the best passage is not similar enough to the question, RegCopilot refuses. The threshold (0.50) was set from data: every real test question scored above 0.54 and every trick question below 0.47.
</details>

<details>
<summary><b>Citation verification</b></summary>

After the answer is written, each sentence is compared with the passage it cites: what share of its key words and **every number** actually appear in that passage? Under 50% gets flagged in the interface. This catches invented numbers and unsupported claims.
</details>

<details>
<summary><b>SSE (Server-Sent Events) streaming</b></summary>

Instead of waiting for the whole answer, the server sends pieces as they’re ready: first the sources, then the answer word by word, then the verification report. That’s why the answer appears to “type itself”.
</details>

---

<a id="decisions"></a>

## ⚖️ Key design decisions and trade-offs

| Decision | Why | What I gave up / the alternative |
|---|---|---|
| **No vector database**; the index ships inside the serverless function | ~9,500 × 256 int8 ≈ 2.4 MB. Exact brute-force search takes ~2 ms, faster than a network call to a hosted vector DB, and free | At ~1M passages I’d move to an ANN index (HNSW via pgvector or Qdrant). The engine interface is ready for that swap |
| **Static embeddings (8M params)** instead of a transformer | Query encoding is a table lookup (< 1 ms, no GPU), so it fits a free serverless tier | Somewhat lower meaning-search quality. `regcopilot eval --compare` benchmarks a 33M-param model to quantify it |
| **Hybrid search** (BM25 + dense) | Regulatory text is full of exact defined terms, *and* users paraphrase. Each method covers the other’s blind spot | More moving parts than either alone |
| **Two engines**: Python builds and evaluates, TypeScript serves | Python has the best data and ML tooling; TypeScript runs natively in serverless functions with fast cold starts | Duplication risk, handled by a parity test suite that must match to 1e-7 |
| **Data versioned in Git** | Every refresh is a reviewable diff, reproducible, and deploys automatically | The repo grows weekly. Fine at this scale; would move to object storage later |
| **Abstain gate before the LLM** | Refusing is cheaper and safer than generating and then filtering | It can occasionally refuse a valid but oddly worded question |
| **Extractive fallback** | The app keeps working, with verbatim quotes, if the model is down, rate-limited or out of credits | Quotes are less readable than a written summary |

---

<a id="faq"></a>

## 🎤 FAQ for interviewers

<details>
<summary><b>How do you stop the model from hallucinating?</b></summary>

Four layers: (1) an **abstain gate** refuses before the model is even called if retrieval is weak; (2) a **strict prompt** allows only the six numbered sources and requires a citation on every factual sentence; (3) **post-hoc verification** scores each sentence against its cited passage and flags weak ones in the UI; (4) users can choose **quotes only**, which never calls a model.
</details>

<details>
<summary><b>How would this scale to RBI’s and SEBI’s whole archive (millions of passages)?</b></summary>

Swap brute-force dense search for an ANN index (HNSW), keep BM25 in an inverted index (OpenSearch or Tantivy), move the index out of the function bundle into object storage or a search service, and shard by regulator and year. Ingestion is already incremental thanks to the HTTP cache, so only new pages are fetched.
</details>

<details>
<summary><b>How do you know a change didn’t make search worse?</b></summary>

The golden set runs in CI on every data refresh, and the pipeline refuses to publish if recall@10 drops below 0.85. Retrieval code is also guarded by Python↔TypeScript parity fixtures, unit tests and Hypothesis property tests (for example: “at most k results and at most 3 per document, for any input”).
</details>

<details>
<summary><b>What was the hardest part?</b></summary>

(1) Parsing RBI’s inconsistent HTML into real structure (chapters, numbered paragraphs, tables) so citations point to meaningful units. (2) Making two implementations in two languages produce **identical rankings**: float64 everywhere, deterministic tie-breaking, and a shared fixture suite. (3) Calibrating abstention from data instead of guessing a threshold.
</details>

<details>
<summary><b>Why isn’t SEBI in the live index?</b></summary>

The SEBI collector is implemented and tested (listing endpoint and PDF parsing), but sebi.gov.in returns `530 BLOCKED` to GitHub’s cloud runners. I chose not to work around a site’s deliberate block. The UI adapts automatically to whichever regulators are in the index.
</details>

<details>
<summary><b>What would you build next?</b></summary>

A cross-encoder re-ranker for the top 24 passages; amendment tracking (“this paragraph was changed by circular X on date Y”); questions that need two documents at once; a harder, independently written test set; and a feedback button that turns real user questions into new test cases.
</details>

---

## 🛠️ Tech stack

| Layer | Technologies |
|---|---|
| **Data pipeline** | Python 3.12 · httpx · BeautifulSoup + lxml · pypdf · NumPy · Model2Vec |
| **Search** | BM25 · static embeddings (int8) · Reciprocal Rank Fusion · Maximal Marginal Relevance |
| **API** | TypeScript serverless function · Server-Sent Events streaming · Netlify AI Gateway (Claude Haiku / GPT-4.1-mini with fallback) |
| **Frontend** | React 19 · React Router 7 · Vite 8 · Tailwind CSS v4 · Motion (animations) · Radix UI · cmdk · Geist, Bricolage Grotesque and Source Serif 4 |
| **Quality** | pytest · Hypothesis · Vitest parity tests · ruff · mypy · CodeQL · Dependabot |
| **Hosting** | Vercel (live) and Netlify, both free tiers · GitHub Actions for the weekly refresh |

---

<a id="structure"></a>

## 📁 Project structure

```
RegCopilot/
├── pipeline/                  🐍 Python: builds the searchable library
│   ├── src/regcopilot/
│   │   ├── sources/           ↳ download and parse RBI (and SEBI) pages
│   │   ├── chunking.py        ↳ cut documents into citable passages
│   │   ├── embed.py           ↳ meaning-search model (exported and verified)
│   │   ├── index.py           ↳ build the search index files
│   │   ├── retrieve.py        ↳ hybrid search (reference implementation)
│   │   ├── answer.py          ↳ abstain, prompt, quotes, verification
│   │   ├── evaluate.py        ↳ score search quality on the test set
│   │   └── api.py, cli.py     ↳ local API server and command line
│   ├── eval/golden.yaml       ↳ the 56 test questions
│   └── tests/                 ↳ unit, retrieval, property and parity-fixture tests
├── engine/                    ⚙️ TypeScript copy of the search engine used by the website
│   ├── src/                   ↳ text, embed, index, search, answer, llm
│   └── test/                  ↳ proves it matches the Python engine exactly
├── netlify/functions/api.mts  🌐 the API (/api/ask, /api/search, …)
├── deploy/vercel/             🚀 adapter and build script for Vercel
├── web/                       🎨 React website (pages, components, styles)
├── data/                      📦 corpus, model, index, reports (rebuilt every Monday by CI)
├── docs/                      📝 architecture, evaluation, design notes, screenshots
└── .github/workflows/         🤖 CI, weekly ingest, CodeQL
```

---

<a id="run"></a>

## 💻 Run it on your computer

**You need:** [Node.js 22+](https://nodejs.org) and [Git](https://git-scm.com). Python is only needed if you want to rebuild the data.

```bash
# 1. Download the project
git clone https://github.com/amannraj0/RegCopilot.git
cd RegCopilot

# 2. Install and start (the search index is already included)
npm install
npm run dev
```

Open **http://localhost:5173**. The full app and API run locally against the committed index.

<details>
<summary><b>Optional: get AI-written answers locally</b></summary>

Without an API key the app answers with exact quotes. For written answers, set one key before `npm run dev`:

```bash
export ANTHROPIC_API_KEY=...    # or: export OPENAI_API_KEY=...
```
</details>

<details>
<summary><b>Optional: rebuild the library from rbi.org.in yourself</b></summary>

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -e "pipeline[dev,models]"
regcopilot ingest        # ~15 min, polite to rbi.org.in (1 request per second)
regcopilot export-model  # download and verify the embedding model
regcopilot build         # build the index
regcopilot eval          # score it on the test set
regcopilot ask "Can a bank offer portfolio management services directly?"
```
</details>

### Tests

```bash
npm test                        # TypeScript engine + parity with Python
cd pipeline && pytest           # pipeline, retrieval, answering and property tests
```

### Deploy your own copy

- **Vercel:** import the repo; [`vercel.json`](vercel.json) does the rest (see [`deploy/vercel`](deploy/vercel)).
- **Netlify:** import the repo; [`netlify.toml`](netlify.toml) does the rest, and Netlify AI Gateway supplies model keys automatically.

---

## 🚧 Limitations

- **RBI only for now.** SEBI support is built but blocked by SEBI’s website for cloud servers (see the FAQ).
- It covers RBI notifications from roughly the last 12 months and the 2025–26 Master Directions for commercial banks, not the full historical archive.
- Citation checking compares words and numbers, not meaning. It catches invented facts but not every subtle misreading.
- The live Vercel demo answers with exact quotes, because no paid AI key is configured there.

## ⚠️ Disclaimer

RegCopilot is an independent student project and a **research aid, not legal advice**. It is not affiliated with or endorsed by the Reserve Bank of India or SEBI. Every answer links to the original document on rbi.org.in. Always read the original before acting.

## 📄 License

MIT © [Aman Raj](https://github.com/amannraj0). The regulatory texts in `data/` belong to the Reserve Bank of India and are included only to build the search index.

<div align="center">
<br>
<b>If you found this project interesting, a ⭐ on the repo is appreciated!</b>
</div>
