// RegCopilot API: one Netlify Function serving every /api/* route.
// The index (≈ a few MB) is bundled with the function and loaded once per warm instance.
import type { Config, Context } from "@netlify/functions";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  ABSTAIN_TEXT, type Filters, type Mode, buildPrompt, extractive, getIndex, isAnswerable, openStream, providers,
  resolveDataDir, search, sourcesFor, verify,
} from "../../engine/src/mod.js";

export const config: Config = { path: "/api/*" };

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
const CACHE_PUBLIC = { "cache-control": "public, max-age=60", "netlify-cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400" };

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
const problem = (status: number, title: string, detail?: string) =>
  json({ type: "about:blank", title, status, detail }, status);

// ---- per-instance rate limiting (token bucket per client IP) ----------------------------------------------------
const buckets = new Map<string, { tokens: number; at: number }>();
function allow(ip: string, cost: number, perMinute: number): boolean {
  const now = Date.now();
  const b = buckets.get(ip) ?? { tokens: perMinute, at: now };
  b.tokens = Math.min(perMinute, b.tokens + ((now - b.at) / 60000) * perMinute);
  b.at = now;
  if (buckets.size > 5000) buckets.clear();
  buckets.set(ip, b);
  if (b.tokens < cost) return false;
  b.tokens -= cost;
  return true;
}

// ---- small LRU for finished generated answers ------------------------------------------------------------------
const answers = new Map<string, unknown>();
function remember(key: string, value: unknown) {
  answers.delete(key);
  answers.set(key, value);
  if (answers.size > 300) answers.delete(answers.keys().next().value!);
}

function parseFilters(raw: any): Filters {
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 20) : []);
  const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  return {
    regulators: arr(raw?.regulators), kinds: arr(raw?.kinds), doc_ids: arr(raw?.doc_ids),
    date_from: date(raw?.date_from), date_to: date(raw?.date_to),
  };
}

async function body(req: Request): Promise<any> {
  const text = await req.text();
  if (text.length > 10_000) throw new Error("body too large");
  return text ? JSON.parse(text) : {};
}

export default async (req: Request, context: Context): Promise<Response> => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api/, "").replace(/\/$/, "") || "/";
  const ip = context.ip ?? "anon";
  try {
    if (req.method === "GET" && route === "/health") {
      const ix = getIndex();
      return json({ ok: true, documents: ix.docs.length, chunks: ix.chunks.length, built_at: ix.manifest.built_at });
    }
    if (req.method === "GET" && route === "/stats") {
      const ix = getIndex();
      const departments: Record<string, number> = {};
      const months: Record<string, number> = {};
      for (const d of ix.docs) {
        if (d.department) departments[d.department] = (departments[d.department] ?? 0) + 1;
        if (d.date) months[d.date.slice(0, 7)] = (months[d.date.slice(0, 7)] ?? 0) + 1;
      }
      return json({ ...ix.manifest, departments, months, generation: providers().length > 0 }, 200, CACHE_PUBLIC);
    }
    if (req.method === "GET" && route === "/eval") {
      const p = join(resolveDataDir(), "eval", "report.json");
      return existsSync(p) ? new Response(readFileSync(p), { headers: { ...JSON_HEADERS, ...CACHE_PUBLIC } }) : json({});
    }
    if (req.method === "GET" && route === "/documents") {
      const ix = getIndex();
      const reg = url.searchParams.get("regulator") ?? "";
      const kind = url.searchParams.get("kind") ?? "";
      const q = (url.searchParams.get("q") ?? "").toLowerCase().slice(0, 100);
      const limit = Math.min(1000, Number(url.searchParams.get("limit") ?? 50) || 50);
      const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
      const rows = ix.docs.filter(
        (d) => (!reg || d.regulator === reg) && (!kind || d.kind === kind) &&
          (!q || d.title.toLowerCase().includes(q) || d.number.toLowerCase().includes(q) || d.department.toLowerCase().includes(q)),
      );
      return json({ total: rows.length, items: rows.slice(offset, offset + limit) }, 200, CACHE_PUBLIC);
    }
    const docMatch = route.match(/^\/documents\/([\w.-]{1,40})$/);
    if (req.method === "GET" && docMatch) {
      const ix = getIndex();
      const i = ix.docById.get(docMatch[1]);
      if (i === undefined) return problem(404, "Document not found");
      const chunks = [];
      for (let c = 0; c < ix.chunks.length; c++) if (ix.docOf[c] === i) chunks.push({ chunk: c, ...ix.chunks[c] });
      const id = ix.docs[i].id;
      const amended_by = ix.docs.filter((d) => d.references?.includes(id)).map((d) => ({ id: d.id, title: d.title, date: d.date }));
      const refs = (ix.docs[i].references ?? []).flatMap((r) => {
        const j = ix.docById.get(r);
        return j === undefined ? [] : [{ id: r, title: ix.docs[j].title, date: ix.docs[j].date }];
      });
      return json({ ...ix.docs[i], chunks, amended_by, refers_to: refs }, 200, CACHE_PUBLIC);
    }
    if (req.method === "POST" && route === "/search") {
      if (!allow(ip, 1, 120)) return problem(429, "Too many requests", "Wait a few seconds and try again.");
      const b = await body(req);
      const query = String(b.query ?? "").trim().slice(0, 500);
      if (query.length < 2) return problem(400, "Query too short");
      const mode: Mode = ["hybrid", "bm25", "dense"].includes(b.mode) ? b.mode : "hybrid";
      const k = Math.min(20, Math.max(1, Number(b.k) || 8));
      const ix = getIndex();
      const t0 = performance.now();
      const hits = search(ix, query, { k, mode, filters: parseFilters(b.filters) });
      const results = sourcesFor(ix, hits).map((s, i) => ({ ...s, bm25_rank: hits[i].bm25Rank, dense_rank: hits[i].denseRank }));
      return json({ results, ms: Math.round((performance.now() - t0) * 100) / 100 });
    }
    if (req.method === "POST" && route === "/ask") return ask(req, ip);
    return problem(404, "Not found");
  } catch (e) {
    console.error(e);
    return problem(500, "Server error", (e as Error).message);
  }
};

async function ask(req: Request, ip: string): Promise<Response> {
  const b = await body(req);
  const question = String(b.question ?? "").trim().slice(0, 500);
  if (question.length < 3) return problem(400, "Question too short");
  const wantsAI = b.generate !== false;
  if (!allow(ip, wantsAI ? 3 : 1, 30)) return problem(429, "Too many questions", "You can ask about ten questions a minute.");
  const filters = parseFilters(b.filters);
  const ix = getIndex();
  const t0 = performance.now();
  const hits = search(ix, question, { k: 6, filters });
  const sources = sourcesFor(ix, hits);
  const retrievalMs = Math.round(performance.now() - t0);
  const key = JSON.stringify([question.toLowerCase(), filters, wantsAI]);

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      try {
        send("sources", { sources, retrieval_ms: retrievalMs });
        if (!isAnswerable(ix, question, hits)) {
          send("token", { text: ABSTAIN_TEXT });
          send("done", { mode: "abstain", model: "", verification: [], ms: Math.round(performance.now() - t0) });
          return;
        }
        const cached = answers.get(key) as { text: string; mode: string; model: string } | undefined;
        if (cached) {
          send("token", { text: cached.text });
          send("done", { ...cached, text: undefined, cached: true, verification: verify(cached.text, sources), ms: Math.round(performance.now() - t0) });
          return;
        }
        let text = "";
        let model = "";
        let mode = "extractive";
        let fallback_reason = "";
        if (wantsAI) {
          const ac = new AbortController();
          const timer = setTimeout(() => ac.abort(), 25_000);
          try {
            const s = await openStream(buildPrompt(question, sources), ac.signal);
            model = s.model;
            mode = "generative";
            for await (const t of s.tokens) {
              text += t;
              send("token", { text: t });
            }
          } catch (e) {
            fallback_reason = (e as Error).message.slice(0, 200);
            if (text) {
              send("token", { text: "\n\n_(The model stopped early; showing what it wrote.)_" });
            } else mode = "extractive";
          } finally {
            clearTimeout(timer);
          }
        }
        if (mode === "extractive") {
          text = extractive(ix, question, sources);
          model = "";
          send("token", { text });
        }
        remember(key, { text, mode, model });
        send("done", { mode, model, fallback_reason, verification: verify(text, sources), ms: Math.round(performance.now() - t0) });
      } catch (e) {
        send("error", { message: (e as Error).message });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
