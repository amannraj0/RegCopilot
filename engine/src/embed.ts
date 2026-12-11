// Static (Model2Vec) embeddings: BERT basic tokenizer + WordPiece + mean of int8 rows.
// Mirrors pipeline/src/regcopilot/embed.py; all arithmetic in float64, as in Python.

export interface ModelConfig {
  name: string;
  dim: number;
  vocab_size: number;
  normalize: boolean;
  lowercase: boolean;
  strip_accents: boolean;
  unk_token: string;
  continuing_prefix: string;
  max_input_chars_per_word: number;
}

export const MAX_TOKENS = 512;

function isPunct(ch: string): boolean {
  const cp = ch.codePointAt(0)!;
  if ((cp >= 33 && cp <= 47) || (cp >= 58 && cp <= 64) || (cp >= 91 && cp <= 96) || (cp >= 123 && cp <= 126)) return true;
  return /\p{P}/u.test(ch);
}

function isCjk(cp: number): boolean {
  return (
    (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0x20000 && cp <= 0x2a6df) ||
    (cp >= 0x2a700 && cp <= 0x2b73f) || (cp >= 0x2b740 && cp <= 0x2b81f) || (cp >= 0x2b820 && cp <= 0x2ceaf) ||
    (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0x2f800 && cp <= 0x2fa1f)
  );
}

export function basicTokens(text: string, lowercase = true, stripAccents = true): string[] {
  let cleaned = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0 || cp === 0xfffd || (/\p{C}/u.test(ch) && !"\t\n\r".includes(ch))) continue;
    if (isCjk(cp)) cleaned += ` ${ch} `;
    else if ("\t\n\r".includes(ch) || /\p{Zs}/u.test(ch)) cleaned += " ";
    else cleaned += ch;
  }
  const tokens: string[] = [];
  for (let w of cleaned.split(/ +/).filter(Boolean)) {
    if (lowercase) w = w.toLowerCase();
    if (stripAccents) w = w.normalize("NFD").replace(/\p{Mn}/gu, "");
    let cur = "";
    for (const ch of w) {
      if (isPunct(ch)) {
        if (cur) tokens.push(cur);
        cur = "";
        tokens.push(ch);
      } else cur += ch;
    }
    if (cur) tokens.push(cur);
  }
  return tokens;
}

export class StaticEmbedder {
  readonly dim: number;
  private vocab = new Map<string, number>();
  private unkId: number;

  constructor(
    readonly cfg: ModelConfig,
    vocabLines: string[],
    private q: Int8Array,
    private scales: Float32Array,
  ) {
    this.dim = cfg.dim;
    vocabLines.forEach((t, i) => t && this.vocab.set(t, i));
    this.unkId = this.vocab.get(cfg.unk_token) ?? -1;
  }

  private wordpiece(word: string): number[] {
    const chars = [...word];
    if (chars.length > this.cfg.max_input_chars_per_word) return [this.unkId];
    const ids: number[] = [];
    let start = 0;
    while (start < chars.length) {
      let end = chars.length;
      let found = -1;
      while (start < end) {
        const sub = chars.slice(start, end).join("");
        const piece = start === 0 ? sub : this.cfg.continuing_prefix + sub;
        const id = this.vocab.get(piece);
        if (id !== undefined) {
          found = id;
          break;
        }
        end -= 1;
      }
      if (found < 0) return [this.unkId];
      ids.push(found);
      start = end;
    }
    return ids;
  }

  tokenIds(text: string): number[] {
    const ids: number[] = [];
    for (const w of basicTokens(text, this.cfg.lowercase, this.cfg.strip_accents)) ids.push(...this.wordpiece(w));
    return ids.filter((i) => i !== this.unkId && i >= 0).slice(0, MAX_TOKENS);
  }

  encode(text: string): Float64Array {
    const v = new Float64Array(this.dim);
    const ids = this.tokenIds(text);
    if (!ids.length) return v;
    for (const id of ids) {
      const s = this.scales[id];
      const off = id * this.dim;
      for (let j = 0; j < this.dim; j++) v[j] += this.q[off + j] * s;
    }
    for (let j = 0; j < this.dim; j++) v[j] /= ids.length;
    if (this.cfg.normalize) {
      let n = 0;
      for (let j = 0; j < this.dim; j++) n += v[j] * v[j];
      n = Math.sqrt(n);
      if (n > 0) for (let j = 0; j < this.dim; j++) v[j] /= n;
    }
    return v;
  }
}
