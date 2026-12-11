// Loads the artifacts written by `regcopilot build` (see pipeline/src/regcopilot/index.py).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

import { type ModelConfig, StaticEmbedder } from "./embed.js";
import { keywordTokens } from "./text.js";

export interface DocMeta {
  id: string;
  regulator: "RBI" | "SEBI";
  kind: "notification" | "master_direction" | "circular" | "master_circular";
  title: string;
  date: string;
  url: string;
  number: string;
  ref: string;
  department: string;
  pdf_url: string;
  references: string[];
  chunks: number;
  words: number;
}

export interface ChunkRow {
  doc: number;
  ord: number;
  path: string;
  para: string;
  text: string;
}

export interface Manifest {
  version: number;
  built_at: string;
  documents: number;
  chunks: number;
  dim: number;
  model: string;
  corpus_sha256: string;
  by_source: Record<string, number>;
  newest: string | null;
  oldest: string | null;
}

const K1 = 1.2;
const B = 0.75;

export class BM25 {
  readonly n: number;
  private lengths: Float64Array;
  private avgdl: number;
  private postings = new Map<string, { ids: Int32Array; tf: Float64Array }>();

  constructor(tokenLists: string[][]) {
    this.n = tokenLists.length;
    this.lengths = Float64Array.from(tokenLists, (t) => t.length);
    let total = 0;
    for (const l of this.lengths) total += l;
    this.avgdl = this.n ? total / this.n : 0;
    const tmp = new Map<string, Map<number, number>>();
    tokenLists.forEach((toks, i) => {
      for (const t of toks) {
        let p = tmp.get(t);
        if (!p) tmp.set(t, (p = new Map()));
        p.set(i, (p.get(i) ?? 0) + 1);
      }
    });
    for (const [t, p] of tmp) this.postings.set(t, { ids: Int32Array.from(p.keys()), tf: Float64Array.from(p.values()) });
  }

  idf(term: string): number {
    const df = this.postings.get(term)?.ids.length ?? 0;
    return Math.log(1 + (this.n - df + 0.5) / (df + 0.5));
  }

  scores(queryTokens: string[]): Float64Array {
    const s = new Float64Array(this.n);
    const avg = this.avgdl || 1;
    for (const t of new Set(queryTokens)) {
      const p = this.postings.get(t);
      if (!p) continue;
      const idf = this.idf(t);
      for (let k = 0; k < p.ids.length; k++) {
        const i = p.ids[k];
        const norm = K1 * (1 - B + (B * this.lengths[i]) / avg);
        s[i] += (idf * p.tf[k] * (K1 + 1)) / (p.tf[k] + norm);
      }
    }
    return s;
  }
}

export class Index {
  readonly manifest: Manifest;
  readonly docs: DocMeta[];
  readonly chunks: ChunkRow[];
  readonly vectors: Int8Array;
  readonly vscale: Float32Array;
  readonly dim: number;
  readonly embedder: StaticEmbedder;
  readonly bm25: BM25;
  readonly docById = new Map<string, number>();
  readonly docOf: Int32Array;

  constructor(dataDir: string) {
    const idx = join(dataDir, "index");
    this.manifest = JSON.parse(readFileSync(join(idx, "manifest.json"), "utf8"));
    this.docs = JSON.parse(readFileSync(join(idx, "docs.json"), "utf8"));
    const rows: [number, number, string, string, string][] = JSON.parse(
      gunzipSync(readFileSync(join(idx, "chunks.json.gz"))).toString("utf8"),
    );
    this.chunks = rows.map(([doc, ord, path, para, text]) => ({ doc, ord, path, para, text }));
    this.dim = this.manifest.dim;
    this.vectors = toInt8(readFileSync(join(idx, "embeddings.i8")));
    this.vscale = toF32(readFileSync(join(idx, "emb_scales.f32")));
    const model = join(dataDir, "model");
    const cfg: ModelConfig = JSON.parse(readFileSync(join(model, "config.json"), "utf8"));
    this.embedder = new StaticEmbedder(
      cfg,
      readFileSync(join(model, "vocab.txt"), "utf8").split("\n"),
      toInt8(readFileSync(join(model, "embeddings.i8"))),
      toF32(readFileSync(join(model, "scales.f32"))),
    );
    this.docs.forEach((d, i) => this.docById.set(d.id, i));
    this.docOf = Int32Array.from(this.chunks, (c) => c.doc);
    this.bm25 = new BM25(this.chunks.map((_, i) => keywordTokens(this.keywordText(i))));
  }

  keywordText(i: number): string {
    const c = this.chunks[i];
    return `${this.docs[c.doc].title}\n${c.path}\n${c.text}`;
  }

  /** Dot product of chunk i's dequantised vector with a float64 query vector. */
  dot(i: number, q: Float64Array): number {
    const off = i * this.dim;
    let s = 0;
    for (let j = 0; j < this.dim; j++) s += this.vectors[off + j] * this.vscale[i] * q[j];
    return s;
  }

  chunkSim(a: number, b: number): number {
    const oa = a * this.dim;
    const ob = b * this.dim;
    const sa = this.vscale[a];
    const sb = this.vscale[b];
    let s = 0;
    for (let j = 0; j < this.dim; j++) s += this.vectors[oa + j] * sa * (this.vectors[ob + j] * sb);
    return s;
  }
}

function toInt8(buf: Buffer): Int8Array {
  return new Int8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

function toF32(buf: Buffer): Float32Array {
  return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

/** Find the data directory in local runs, tests and inside a deployed Netlify Function. */
export function resolveDataDir(): string {
  const candidates = [
    process.env.REGCOPILOT_DATA,
    join(process.cwd(), "data"),
    join(process.cwd(), "..", "data"),
    "/var/task/data",
  ].filter(Boolean) as string[];
  for (const c of candidates) if (existsSync(join(c, "index", "manifest.json"))) return c;
  throw new Error(`index not found in ${candidates.join(", ")}`);
}

let cached: Index | undefined;
export function getIndex(): Index {
  cached ??= new Index(resolveDataDir());
  return cached;
}
