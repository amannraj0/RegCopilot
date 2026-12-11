// Hybrid retrieval: BM25 + dense, Reciprocal Rank Fusion, MMR. Mirrors pipeline/src/regcopilot/retrieve.py.
import type { Index } from "./index.js";
import { keywordTokens } from "./text.js";

export type Mode = "hybrid" | "bm25" | "dense";

export interface Filters {
  regulators?: string[];
  kinds?: string[];
  date_from?: string;
  date_to?: string;
  doc_ids?: string[];
}

export interface Hit {
  chunk: number;
  score: number;
  bm25Rank: number | null;
  denseRank: number | null;
}

export const RRF_K = 60;
export const CANDIDATES = 100;
export const MMR_LAMBDA = 0.75;
export const PER_DOC = 3;

const NUMBER_QUERY =
  /\b(?:RBI\/(?:[A-Z]+\/)?\d{4}-\d{2}\/\d+|[A-Z]{2,6}(?:\.[A-Z0-9]+){1,6}\/[\d.-]+\/\d{4}-\d{2}|SEBI\/HO\/[\w/\-()]+\/\d{4}\/\d+|HO\/[\w/\-()]+\/\d{4})\b/gi;

export function allowedMask(index: Index, f?: Filters): Uint8Array {
  const n = index.chunks.length;
  const mask = new Uint8Array(n).fill(1);
  if (!f) return mask;
  const okDoc = index.docs.map((d) => {
    if (f.regulators?.length && !f.regulators.includes(d.regulator)) return false;
    if (f.kinds?.length && !f.kinds.includes(d.kind)) return false;
    if (f.date_from && (d.date || "") < f.date_from) return false;
    if (f.date_to && (d.date || "9999") > f.date_to) return false;
    if (f.doc_ids?.length && !f.doc_ids.includes(d.id)) return false;
    return true;
  });
  for (let i = 0; i < n; i++) mask[i] = okDoc[index.docOf[i]] ? 1 : 0;
  return mask;
}

export function numberMatches(index: Index, query: string): number[] {
  const wanted = new Set([...query.matchAll(NUMBER_QUERY)].map((m) => m[0].toUpperCase()));
  if (!wanted.size) return [];
  const hits: number[] = [];
  index.docs.forEach((d, i) => {
    for (const field of [d.number ?? "", d.ref ?? ""]) {
      const F = field.toUpperCase();
      if (F && [...wanted].some((w) => F.includes(w) || w.includes(F))) {
        hits.push(i);
        break;
      }
    }
  });
  return hits;
}

function ranked(scores: Float64Array, mask: Uint8Array, limit: number): number[] {
  const idx: number[] = [];
  for (let i = 0; i < scores.length; i++) if (mask[i] && scores[i] > 0) idx.push(i);
  idx.sort((a, b) => scores[b] - scores[a] || a - b);
  return idx.slice(0, limit);
}

export interface SearchOptions {
  k?: number;
  filters?: Filters;
  mode?: Mode;
  mmr?: boolean;
  perDoc?: number;
}

export function search(index: Index, query: string, opts: SearchOptions = {}): Hit[] {
  const k = opts.k ?? 8;
  const mode = opts.mode ?? "hybrid";
  const perDoc = opts.perDoc ?? PER_DOC;
  let mask = allowedMask(index, opts.filters);
  const exact = numberMatches(index, query);
  if (exact.length) {
    const set = new Set(exact);
    mask = mask.map((m, i) => (m && set.has(index.docOf[i]) ? 1 : 0));
  }
  let bm25List: number[] = [];
  let denseList: number[] = [];
  if (mode === "hybrid" || mode === "bm25") bm25List = ranked(index.bm25.scores(keywordTokens(query)), mask, CANDIDATES);
  const qv = index.embedder.encode(query);
  const hasQ = qv.some((x) => x !== 0);
  if ((mode === "hybrid" || mode === "dense") && hasQ) {
    const s = new Float64Array(index.chunks.length);
    for (let i = 0; i < s.length; i++) s[i] = mask[i] ? index.dot(i, qv) + 1e-12 : 0;
    denseList = ranked(s, mask, CANDIDATES);
  }
  if (exact.length && !bm25List.length && !denseList.length) {
    for (let i = 0; i < mask.length && bm25List.length < CANDIDATES; i++) if (mask[i]) bm25List.push(i);
  }
  const br = new Map(bm25List.map((c, r) => [c, r]));
  const dr = new Map(denseList.map((c, r) => [c, r]));
  const fused = new Map<number, number>();
  for (const c of new Set([...br.keys(), ...dr.keys()])) {
    let s = 0;
    if (br.has(c)) s += 1 / (RRF_K + br.get(c)! + 1);
    if (dr.has(c)) s += 1 / (RRF_K + dr.get(c)! + 1);
    fused.set(c, s);
  }
  const order = [...fused.keys()].sort((a, b) => fused.get(b)! - fused.get(a)! || a - b);
  if (!order.length) return [];
  const picked = opts.mmr === false ? cap(index, order, k, perDoc) : mmrPick(index, order.slice(0, Math.max(k * 4, 24)), fused, k, perDoc);
  return picked.map((c) => ({ chunk: c, score: fused.get(c)!, bm25Rank: br.get(c) ?? null, denseRank: dr.get(c) ?? null }));
}

function cap(index: Index, order: number[], k: number, perDoc: number): number[] {
  const out: number[] = [];
  const seen = new Map<number, number>();
  for (const c of order) {
    const d = index.chunks[c].doc;
    if ((seen.get(d) ?? 0) >= perDoc) continue;
    seen.set(d, (seen.get(d) ?? 0) + 1);
    out.push(c);
    if (out.length === k) break;
  }
  return out;
}

function mmrPick(index: Index, pool: number[], fused: Map<number, number>, k: number, perDoc: number): number[] {
  const top = fused.get(pool[0])!;
  const out: number[] = [];
  const seen = new Map<number, number>();
  let rest = [...pool];
  while (rest.length && out.length < k) {
    let best = -1;
    let bestVal = -1e18;
    for (const c of rest) {
      if ((seen.get(index.chunks[c].doc) ?? 0) >= perDoc) continue;
      let sim = 0;
      for (const o of out) sim = Math.max(sim, index.chunkSim(c, o));
      const val = MMR_LAMBDA * (fused.get(c)! / top) - (1 - MMR_LAMBDA) * sim;
      if (val > bestVal + 1e-12) {
        best = c;
        bestVal = val;
      }
    }
    if (best < 0) break;
    out.push(best);
    const d = index.chunks[best].doc;
    seen.set(d, (seen.get(d) ?? 0) + 1);
    rest = rest.filter((c) => c !== best);
  }
  return out;
}
