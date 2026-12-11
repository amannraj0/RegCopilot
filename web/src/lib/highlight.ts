// Which sentences of a source passage does the answer lean on? For every answer sentence that cites
// source n, mark the sentence in source n that shares the most content words with it.
import { keywordTokens, sentences } from "../../../engine/src/text";

export interface Segment {
  text: string;
  marked: boolean;
}

const CITE = /\[(\d{1,2})\]/g;

export function citedSentences(answer: string): { sentence: string; cites: number[] }[] {
  return sentences(answer.replaceAll("\n- ", "\n").replaceAll("\n* ", "\n"))
    .map((s) => ({ sentence: s, cites: [...s.matchAll(CITE)].map((m) => Number(m[1])) }))
    .filter((s) => s.cites.length);
}

export function segmentsFor(sourceText: string, n: number, answer: string): Segment[] {
  const sents = sentences(sourceText);
  const toks = sents.map((s) => new Set(keywordTokens(s)));
  const marked = new Set<number>();
  for (const { sentence, cites } of citedSentences(answer)) {
    if (!cites.includes(n)) continue;
    const q = keywordTokens(sentence.replace(CITE, "")).filter((t) => t.length > 2 || /^\d+$/.test(t));
    if (!q.length) continue;
    let best = -1;
    let bestScore = 0;
    toks.forEach((t, i) => {
      const s = q.filter((w) => t.has(w)).length / q.length;
      if (s > bestScore) {
        bestScore = s;
        best = i;
      }
    });
    if (best >= 0 && bestScore >= 0.3) marked.add(best);
  }
  // Re-cut the original text so whitespace and line breaks survive.
  const out: Segment[] = [];
  let rest = sourceText;
  sents.forEach((s, i) => {
    const at = rest.indexOf(s);
    if (at < 0) return;
    if (at > 0) out.push({ text: rest.slice(0, at), marked: false });
    out.push({ text: s, marked: marked.has(i) });
    rest = rest.slice(at + s.length);
  });
  if (rest) out.push({ text: rest, marked: false });
  return out;
}
