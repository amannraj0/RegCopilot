// Python ↔ TypeScript parity: the production API (TypeScript) must rank and answer exactly like the
// reference pipeline (Python). Fixtures come from pipeline/tests/make_parity_fixtures.py.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { buildPrompt, extractive, isAnswerable, sourcesFor, verify } from "../src/answer.js";
import { basicTokens } from "../src/embed.js";
import { Index } from "../src/index.js";
import { numberMatches, search } from "../src/search.js";
import { keywordTokens, sentences } from "../src/text.js";

const FIX = join(import.meta.dirname, "fixtures");
const expected = JSON.parse(readFileSync(join(FIX, "expected.json"), "utf8"));
const ix = new Index(join(FIX, "data"));

describe("text", () => {
  for (const t of expected.texts) {
    it(`tokenizes: ${t.text.slice(0, 40)}`, () => {
      expect(keywordTokens(t.text)).toEqual(t.keyword_tokens);
      expect(sentences(t.text)).toEqual(t.sentences);
      expect(basicTokens(t.text)).toEqual(t.basic_tokens);
    });
    it(`embeds: ${t.text.slice(0, 40)}`, () => {
      const v = ix.embedder.encode(t.text);
      t.embedding.forEach((x: number, j: number) => expect(v[j]).toBeCloseTo(x, 7));
    });
  }
});

describe("retrieval and answers", () => {
  for (const q of expected.queries) {
    it(`matches Python for: ${q.query}`, () => {
      expect(numberMatches(ix, q.query)).toEqual(q.numbers);
      for (const mode of ["hybrid", "bm25", "dense"] as const) {
        const hits = search(ix, q.query, { k: 5, mode });
        expect(hits.map((h) => h.chunk)).toEqual(q[mode].map((r: number[]) => r[0]));
        hits.forEach((h, i) => expect(h.score).toBeCloseTo(q[mode][i][1], 10));
      }
      expect(search(ix, q.query, { k: 5, mmr: false }).map((h) => h.chunk)).toEqual(q.hybrid_nommr);
      expect(search(ix, q.query, { k: 5, filters: { regulators: ["SEBI"] } }).map((h) => h.chunk)).toEqual(q.sebi_only);
      const hits = search(ix, q.query, { k: 6 });
      const srcs = sourcesFor(ix, hits);
      expect(isAnswerable(ix, q.query, hits)).toBe(q.answerable);
      expect(buildPrompt(q.query, srcs)).toBe(q.prompt);
      const ext = srcs.length ? extractive(ix, q.query, srcs) : "";
      expect(ext).toBe(q.extractive);
      expect(srcs.length ? verify(ext, srcs) : []).toEqual(q.verify);
    });
  }
});

describe("index", () => {
  it("loads manifest and BM25", () => {
    expect(ix.docs.length).toBe(3);
    expect(ix.chunks.length).toBe(ix.manifest.chunks);
    expect(ix.bm25.idf("zzzz")).toBeGreaterThan(ix.bm25.idf("bank"));
  });
});
