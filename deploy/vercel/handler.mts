// Vercel adapter: runs the same /api/* handler as the Netlify Function inside a Vercel Node function.
// Bundled into .vercel/output/functions/api.func/index.mjs by deploy/vercel/build.mjs.
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

process.env.REGCOPILOT_DATA ??= join(dirname(fileURLToPath(import.meta.url)), "data");

const { default: api } = await import("../../netlify/functions/api.mts");

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  // The route rewrite passes the original path in ?__path=…; fall back to the URL itself.
  const path = url.searchParams.get("__path");
  url.searchParams.delete("__path");
  const pathname = path !== null ? `/api/${path}` : url.pathname;
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const request = new Request(`https://${req.headers.host ?? "localhost"}${pathname}${url.search}`, {
    method: req.method,
    headers,
    body: ["GET", "HEAD"].includes(req.method ?? "GET") ? undefined : Buffer.concat(chunks),
  });
  const ip = String(req.headers["x-real-ip"] ?? req.headers["x-forwarded-for"] ?? "anon").split(",")[0].trim();
  const response = await api(request, { ip } as never);
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  if (!response.body) return res.end();
  const reader = response.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    res.write(value);
  }
  res.end();
}
