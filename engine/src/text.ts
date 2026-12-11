// Keyword tokenizer and sentence splitter. Must match pipeline/src/regcopilot/text.py exactly;
// engine/test/parity.test.ts checks both against shared fixtures.

const STOPWORDS = new Set(
  `a an and are as at be been being by can could did do does for from had has have how i if in into is it its
  may might must no not of on or our shall should so such than that the their them then there these they this
  those to was were what when where which while who whom why will with would you your`.split(/\s+/).filter(Boolean),
);

function stem(t: string): string {
  if (t.length > 4 && !/^\d+$/.test(t)) {
    if (t.endsWith("ies")) return t.slice(0, -3) + "y";
    if (t.endsWith("s") && !t.endsWith("ss") && !t.endsWith("us") && !t.endsWith("is")) return t.slice(0, -1);
  }
  return t;
}

export function keywordTokens(text: string): string[] {
  const folded = text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  const out: string[] = [];
  for (const m of folded.matchAll(/[a-z0-9]+/g)) {
    if (!STOPWORDS.has(m[0])) out.push(stem(m[0]));
  }
  return out;
}

const SENT_END = /(?<=[.;:?!])\s+(?=[("“‘A-Z0-9])/;
const ABBREV = /(?:\b(?:No|Nos|Rs|viz|i\.e|e\.g|etc|Sr|Dr|Mr|Ms|Ltd|Pvt|Co|Govt|Dept|para|Para|Sec|vs|cf)\.)$/;
const MARKER = /^\(?[0-9ivxa-z]{1,4}[.)]$/;

export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    let buf = "";
    for (const p of line.split(SENT_END)) {
      buf = buf ? `${buf} ${p}`.trim() : p;
      if (ABBREV.test(buf) || MARKER.test(buf)) continue;
      out.push(buf);
      buf = "";
    }
    if (buf) out.push(buf);
  }
  return out;
}
