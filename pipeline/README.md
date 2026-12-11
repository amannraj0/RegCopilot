# regcopilot (pipeline)

The offline half of RegCopilot: collect → parse → chunk → embed → index → evaluate. See [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).

```bash
pip install -e ".[dev]"          # add ,models for export-model / eval --compare
regcopilot ingest                # writes ../data/corpus and ../data/reports/ingest.json
regcopilot export-model          # Model2Vec potion-base-8M → ../data/model (verified against model2vec)
regcopilot build                 # ../data/index
regcopilot eval                  # ../data/eval/report.json
regcopilot ask "What is the Central Fraud Registry?"
regcopilot serve                 # FastAPI reference API on :8000 (same routes as the Netlify function)
pytest                           # unit, retrieval, property and fixture tests
```

Run commands from the repository root, or set `REGCOPILOT_ROOT`.
