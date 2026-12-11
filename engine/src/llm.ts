// Streaming LLM calls through Netlify AI Gateway (or any Anthropic / OpenAI-compatible endpoint).
// The Gateway injects ANTHROPIC_API_KEY / ANTHROPIC_BASE_URL and OPENAI_API_KEY / OPENAI_BASE_URL at runtime.
import { SYSTEM_PROMPT } from "./answer.js";

export interface Provider {
  name: "anthropic" | "openai";
  model: string;
}

export function providers(env: Record<string, string | undefined> = process.env): Provider[] {
  const out: Provider[] = [];
  const list = (v: string | undefined, d: string) => (v ?? d).split(",").map((s) => s.trim()).filter(Boolean);
  if (env.ANTHROPIC_API_KEY)
    for (const m of list(env.ANTHROPIC_MODELS, "claude-haiku-4-5")) out.push({ name: "anthropic", model: m });
  if (env.OPENAI_API_KEY)
    for (const m of list(env.OPENAI_MODELS, "gpt-4.1-mini,gpt-5-mini")) out.push({ name: "openai", model: m });
  return out;
}

async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
    }
  }
}

/** Open a stream with the first provider that accepts the request. Throws if none does. */
export async function openStream(
  prompt: string,
  signal: AbortSignal,
  env: Record<string, string | undefined> = process.env,
): Promise<{ model: string; tokens: AsyncGenerator<string> }> {
  const errors: string[] = [];
  for (const p of providers(env)) {
    try {
      const res =
        p.name === "anthropic"
          ? await fetch(`${(env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com").replace(/\/$/, "")}/v1/messages`, {
              method: "POST",
              signal,
              headers: {
                "content-type": "application/json",
                "x-api-key": env.ANTHROPIC_API_KEY!,
                "anthropic-version": "2023-06-01",
              },
              body: JSON.stringify({
                model: p.model, max_tokens: 700, temperature: 0, stream: true, system: SYSTEM_PROMPT,
                messages: [{ role: "user", content: prompt }],
              }),
            })
          : await fetch(`${(env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "")}/chat/completions`, {
              method: "POST",
              signal,
              headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` },
              body: JSON.stringify({
                model: p.model, stream: true,
                messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
              }),
            });
      if (!res.ok || !res.body) {
        errors.push(`${p.model}: HTTP ${res.status}`);
        await res.body?.cancel();
        continue;
      }
      const body = res.body;
      const tokens = (async function* () {
        for await (const data of sseData(body)) {
          if (data === "[DONE]") return;
          let ev: any;
          try {
            ev = JSON.parse(data);
          } catch {
            continue;
          }
          if (p.name === "anthropic") {
            if (ev.type === "content_block_delta" && ev.delta?.text) yield ev.delta.text as string;
            if (ev.type === "error") throw new Error(ev.error?.message ?? "stream error");
          } else {
            const t = ev.choices?.[0]?.delta?.content;
            if (t) yield t as string;
          }
        }
      })();
      return { model: p.model, tokens };
    } catch (e) {
      if (signal.aborted) throw e;
      errors.push(`${p.model}: ${(e as Error).message}`);
    }
  }
  throw new Error(errors.length ? errors.join("; ") : "no model configured");
}
