# Evaluation

## The test set

[`pipeline/eval/golden.yaml`](../pipeline/eval/golden.yaml) has **48 answerable questions** across 39 Master Directions and 9 notifications, each listing the document(s) that answer it, plus **8 off-topic questions** that nothing in the library answers.

Questions are written in plain words, as a compliance analyst might ask them, not copied from the text. Where two documents legitimately answer (a Direction and the amendment that changed it), both are listed.

## Metrics

For each question the ranked passages are collapsed into a ranked list of documents (first appearance), then:

* **Recall@k**: is an answering document in the top k?
* **MRR@10**: 1 / rank of the first answering document (0 if not in the top 10).
* **nDCG@10**: rank-discounted gain over all answering documents.
* **Abstention**: answered when the answer exists, and declined when it doesn't.

`regcopilot eval` writes `data/eval/report.json`, which the app's Quality page renders. The weekly workflow **refuses to publish a refreshed index if hybrid recall@10 falls below 0.85**.

## Results (index of 11 Dec 2026: 451 documents, 9,164 passages)

| Method | R@1 | R@5 | R@10 | MRR@10 | nDCG@10 |
|---|---:|---:|---:|---:|---:|
| BM25 | 0.750 | 1.000 | 1.000 | 0.866 | 0.898 |
| Dense (potion-base-8M) | 0.625 | 0.958 | 0.979 | 0.756 | 0.803 |
| Hybrid (RRF) | 0.729 | 1.000 | 1.000 | 0.840 | 0.873 |
| Hybrid + MMR (shipped) | 0.729 | 1.000 | 1.000 | 0.840 | 0.873 |

Abstention: 48/48 answered, 8/8 declined.

## Reading these honestly

* **Lexical bias.** The questions were written while reading the passages, so they reuse the regulator's vocabulary ("Swiss challenge", "FCNR(B)", "Central Fraud Registry"). That favours BM25, which is why it edges out hybrid on rank. Regulatory text is also unusually keyword-friendly: exact defined terms matter.
* **Why hybrid anyway.** Users don't know the defined terms. Hybrid keeps BM25's recall@5 (1.000) while adding robustness to paraphrase, and the cost is about 2 ms. MMR changes nothing on this set because it only re-orders within the top 24; its job is to stop one long Direction filling all six source slots, which matters for the answer more than for document recall.
* **What a fairer set needs.** Questions written by someone who hasn't seen the text, questions whose answer needs two documents (a Direction plus its amendment), and adversarial near-misses (right topic, wrong bank type, such as an SFB vs a commercial bank rule). These are the next things to add.
* **Abstention margin.** The gap between the lowest answerable top-3 cosine (0.54) and the highest off-topic one (0.47) is real but narrow. The gate is 0.50; an off-topic but finance-flavoured question ("best laptop under fifty thousand rupees" scores 0.44) shows why the keyword rule also requires cosine ≥ 0.40.

## Reproduce

```bash
cd pipeline && pip install -e ".[dev]"
regcopilot eval                     # all four methods + abstention
pip install -e ".[models]" && regcopilot eval --compare   # adds bge-small (33M params) dense-only, for reference
```
