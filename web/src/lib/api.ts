// Typed client for the RegCopilot API (netlify/functions/api.mts).

export type Regulator = "RBI" | "SEBI";
export type Kind = "notification" | "master_direction" | "circular" | "master_circular";

export interface Filters {
  regulators?: Regulator[];
  kinds?: Kind[];
  date_from?: string;
  date_to?: string;
  doc_ids?: string[];
}

export interface DocMeta {
  id: string;
  regulator: Regulator;
  kind: Kind;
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

export interface Source {
  n: number;
  chunk: number;
  doc_id: string;
  title: string;
  regulator: Regulator;
  kind: Kind;
  number: string;
  date: string;
  url: string;
  path: string;
  para: string;
  text: string;
  score: number;
  bm25_rank?: number | null;
  dense_rank?: number | null;
}

export interface Check {
  sentence: string;
  cites: number[];
  support: number | null;
  ok: boolean;
}

export interface Stats {
  documents: number;
  chunks: number;
  dim: number;
  model: string;
  built_at: string;
  newest: string | null;
  oldest: string | null;
  by_source: Record<string, number>;
  departments: Record<string, number>;
  months: Record<string, number>;
  /** Whether a language model is configured on the server (otherwise answers are quotes). */
  generation?: boolean;
}

export interface DocFull extends Omit<DocMeta, "chunks"> {
  chunks: { chunk: number; ord: number; path: string; para: string; text: string }[];
  amended_by: { id: string; title: string; date: string }[];
  refers_to: { id: string; title: string; date: string }[];
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(path, { signal });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.title ?? `HTTP ${r.status}`);
  return r.json();
}

export const api = {
  stats: (s?: AbortSignal) => get<Stats>("/api/stats", s),
  eval: (s?: AbortSignal) => get<EvalReport>("/api/eval", s),
  documents: (params: Record<string, string | number>, s?: AbortSignal) =>
    get<{ total: number; items: DocMeta[] }>(`/api/documents?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`, s),
  document: (id: string, s?: AbortSignal) => get<DocFull>(`/api/documents/${encodeURIComponent(id)}`, s),
  async search(query: string, filters: Filters, mode = "hybrid", k = 10, signal?: AbortSignal) {
    const r = await fetch("/api/search", {
      method: "POST", signal, headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, filters, mode, k }),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail ?? `HTTP ${r.status}`);
    return (await r.json()) as { results: Source[]; ms: number };
  },
};

export interface AskDone {
  mode: "generative" | "extractive" | "abstain";
  model: string;
  verification: Check[];
  ms: number;
  cached?: boolean;
  fallback_reason?: string;
}

export interface AskHandlers {
  onSources(sources: Source[], retrievalMs: number): void;
  onToken(text: string): void;
  onDone(done: AskDone): void;
}

/** POST /api/ask and dispatch the server-sent events as they arrive. */
export async function ask(question: string, filters: Filters, generate: boolean, h: AskHandlers, signal: AbortSignal) {
  const r = await fetch("/api/ask", {
    method: "POST", signal, headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify({ question, filters, generate }),
  });
  if (!r.ok || !r.body) {
    const p = await r.json().catch(() => null);
    throw new Error(p?.detail ?? p?.title ?? `HTTP ${r.status}`);
  }
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let event = "message";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      const payload = data ? JSON.parse(data) : {};
      if (event === "sources") h.onSources(payload.sources, payload.retrieval_ms);
      else if (event === "token") h.onToken(payload.text);
      else if (event === "done") h.onDone(payload);
      else if (event === "error") throw new Error(payload.message);
    }
  }
}

export interface EvalRow {
  "recall@1": number;
  "recall@5": number;
  "recall@10": number;
  "mrr@10": number;
  "ndcg@10": number;
  p50_ms: number;
  p95_ms: number;
}

export interface EvalReport {
  generated_at?: string;
  summary?: Record<string, EvalRow> & {
    abstention?: { answered_when_answerable: number; declined_when_unanswerable: number; answerable_questions: number; unanswerable_questions: number };
    comparison?: Record<string, Partial<EvalRow> & { index_seconds?: number; params?: string }>;
  };
  questions?: { id: string; question: string; relevant: string[]; top: string[]; "recall@5": number; "mrr@10": number }[];
}

// One shared /api/stats request for the whole app.
import { useEffect, useState } from "react";
let statsPromise: Promise<Stats> | null = null;
export function useStats(): Stats | null {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    statsPromise ??= api.stats().catch((e) => { statsPromise = null; throw e; });
    let live = true;
    statsPromise.then((v) => live && setS(v)).catch(() => {});
    return () => { live = false; };
  }, []);
  return s;
}

/** Regulators actually present in the index, e.g. ["RBI"] or ["RBI", "SEBI"]. */
export function regulatorsIn(s: Stats | null): Regulator[] {
  if (!s) return ["RBI"];
  const set = new Set(Object.keys(s.by_source).map((k) => k.split(":")[0].toUpperCase() as Regulator));
  return (["RBI", "SEBI"] as Regulator[]).filter((r) => set.has(r));
}

export function sourceNames(s: Stats | null): string {
  return regulatorsIn(s).join(" and ");
}
