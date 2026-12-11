// Answering: abstain check, extractive answers, citation verification and the LLM prompt.
// Mirrors pipeline/src/regcopilot/answer.py.
import type { Index } from "./index.js";
import type { Hit } from "./search.js";
import { keywordTokens, sentences } from "./text.js";

export const MIN_DENSE = 0.5;
export const MIN_KEYWORD_COVERAGE = 0.7;
export const MIN_DENSE_WITH_KEYWORDS = 0.4;
export const SUPPORT_THRESHOLD = 0.5;
export const ABSTAIN_TEXT = "I couldn't find this in the indexed circulars. Try different words, or widen the filters.";

export const SYSTEM_PROMPT = `You are RegCopilot, a research assistant for Indian financial regulation (RBI and SEBI).
Rules:
1. Answer ONLY from the numbered sources. Do not use outside knowledge.
2. Put a citation like [2] after every sentence that states a fact. Cite the most specific source.
3. If the sources do not answer the question, say "I couldn't find this in the indexed circulars." and stop.
4. Be exact with numbers, amounts, dates, paragraph numbers and who a rule applies to.
5. If sources disagree, prefer the most recent one and say which circular amends or supersedes the other.
6. Format: a direct answer in one or two sentences, then up to five short bullet points with the specifics.
7. This is research help, not legal advice. Do not add disclaimers; the interface shows one.`;

export interface Source {
  n: number;
  chunk: number;
  doc_id: string;
  title: string;
  regulator: string;
  kind: string;
  number: string;
  date: string;
  url: string;
  path: string;
  para: string;
  text: string;
  score: number;
}

export interface Check {
  sentence: string;
  cites: number[];
  support: number | null;
  ok: boolean;
}

export function sourcesFor(index: Index, hits: Hit[]): Source[] {
  return hits.map((h, i) => {
    const c = index.chunks[h.chunk];
    const d = index.docs[c.doc];
    return {
      n: i + 1, chunk: h.chunk, doc_id: d.id, title: d.title, regulator: d.regulator, kind: d.kind,
      number: d.number, date: d.date, url: d.url, path: c.path, para: c.para, text: c.text,
      score: Math.round(h.score * 1e6) / 1e6,
    };
  });
}

function vdot(a: Float64Array, b: Float64Array): number {
  let s = 0;
  for (let j = 0; j < a.length; j++) s += a[j] * b[j];
  return s;
}

export function isAnswerable(index: Index, query: string, hits: Hit[]): boolean {
  if (!hits.length) return false;
  const qv = index.embedder.encode(query);
  const top = hits.slice(0, 3);
  const bestDense = Math.max(...top.map((h) => index.dot(h.chunk, qv)));
  const q = new Set(keywordTokens(query));
  if (!q.size) return bestDense >= MIN_DENSE;
  const cover = Math.max(
    ...top.map((h) => {
      const t = new Set(keywordTokens(index.keywordText(h.chunk)));
      let n = 0;
      for (const w of q) if (t.has(w)) n++;
      return n / q.size;
    }),
  );
  return bestDense >= MIN_DENSE || (cover >= MIN_KEYWORD_COVERAGE && bestDense >= MIN_DENSE_WITH_KEYWORDS);
}

export function buildPrompt(question: string, sources: Source[]): string {
  const parts = [`Question: ${question}`, "", "Sources:"];
  for (const s of sources) {
    const loc = [s.path, s.para ? `para ${s.para}` : ""].filter(Boolean).join(" › ");
    parts.push(`[${s.n}] ${s.title} (${s.regulator} ${s.number || s.kind}, ${s.date})` + (loc ? ` — ${loc}` : ""));
    parts.push(s.text);
    parts.push("");
  }
  return parts.join("\n");
}

const CITE = /\[(\d{1,2})\]/g;

export function support(sentence: string, sourceText: string): number {
  const words = keywordTokens(sentence.replace(CITE, "")).filter((t) => t.length > 2 || /^\d+$/.test(t));
  if (!words.length) return 1;
  const src = new Set(keywordTokens(sourceText));
  return words.filter((w) => src.has(w)).length / words.length;
}

export function verify(text: string, sources: Source[]): Check[] {
  const byN = new Map(sources.map((s) => [s.n, s]));
  const out: Check[] = [];
  for (const sent of sentences(text.replaceAll("\n- ", "\n").replaceAll("\n* ", "\n"))) {
    const cites = [...sent.matchAll(CITE)].map((m) => Number(m[1])).filter((n) => byN.has(n));
    if (!cites.length) {
      out.push({ sentence: sent, cites: [], support: null, ok: keywordTokens(sent).length < 4 });
      continue;
    }
    const best = Math.max(...cites.map((n) => support(sent, byN.get(n)!.text)));
    out.push({ sentence: sent, cites, support: Math.round(best * 1000) / 1000, ok: best >= SUPPORT_THRESHOLD });
  }
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / Math.max(1, a.size + b.size - inter);
}

export function extractive(index: Index, query: string, sources: Source[], maxSentences = 5): string {
  const qv = index.embedder.encode(query);
  const q = new Set(keywordTokens(query));
  const cands: { score: number; n: number; pos: number; sent: string; toks: Set<string> }[] = [];
  for (const s of sources) {
    sentences(s.text).forEach((sent, pos) => {
      if (sent.split(/\s+/).length < 6 || sent.trimEnd().endsWith(":")) return; // too short, or a lead-in to a list/table
      const toks = new Set(keywordTokens(sent));
      let inter = 0;
      for (const w of q) if (toks.has(w)) inter++;
      const score = 0.6 * vdot(index.embedder.encode(sent), qv) + 0.4 * (q.size ? inter / q.size : 0) - 0.01 * (s.n - 1);
      cands.push({ score, n: s.n, pos, sent, toks });
    });
  }
  cands.sort((a, b) => b.score - a.score || a.n - b.n || a.pos - b.pos);
  const picked: typeof cands = [];
  for (const c of cands) {
    if (picked.some((p) => jaccard(c.toks, p.toks) > 0.6)) continue;
    picked.push(c);
    if (picked.length === maxSentences) break;
  }
  picked.sort((a, b) => a.n - b.n || a.pos - b.pos);
  return "Here is what the most relevant circulars say:\n" + picked.map((c) => `- ${c.sent} [${c.n}]`).join("\n");
}
