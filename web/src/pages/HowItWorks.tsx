import { useEffect, useState } from "react";

import { type Stats, api } from "../lib/api";
import { fmtDate, fmtInt } from "../lib/format";

const STEPS = [
  {
    title: "Collect",
    where: "Every Monday, GitHub Actions",
    body: "A polite crawler (one request a second per site, retries with backoff, an on-disk cache) reads RBI notifications and Master Directions from rbi.org.in. Master Directions are re-read every week because RBI updates them in place. A SEBI collector (circular pages and their PDFs) is built in, but sebi.gov.in currently refuses automated requests from cloud servers, so SEBI documents appear only when the pipeline is run from a machine it accepts.",
  },
  {
    title: "Structure",
    where: "Python",
    body: "Each page becomes a document with its circular number, date, department and references to other circulars, plus a list of blocks: chapter and section headings, numbered paragraphs and tables. Tables of contents and signatures are dropped.",
  },
  {
    title: "Chunk",
    where: "Python",
    body: "Blocks are packed into passages of about 170 words. A passage never crosses a heading, starts a new one at each numbered paragraph, and remembers where it sits, such as “Chapter VI › Customer Due Diligence” and “¶ 23”. That location is what you see in the source pane.",
  },
  {
    title: "Index",
    where: "Python, then committed to Git",
    body: "Two indexes. A keyword index (BM25) for exact terms like “Rs 50,000” or “Form 60”. A meaning index from a small static embedding model (Model2Vec, 8M parameters, 256 dimensions, stored as int8) so that “notary abroad” also finds “certified by a notary public in the country of residence”.",
  },
  {
    title: "Search",
    where: "TypeScript, Netlify Function",
    body: "Your question runs against both indexes. The two ranked lists are merged with Reciprocal Rank Fusion, then Maximal Marginal Relevance picks six passages that are relevant but not repetitive, at most three per document. Circular numbers in the question jump straight to that circular.",
  },
  {
    title: "Answer",
    where: "Netlify AI Gateway",
    body: "If the passages are not close enough to the question, the assistant says it couldn’t find the answer instead of guessing. Otherwise a language model writes a short answer from the six numbered passages only, citing each sentence. With “Quotes only”, or if the model is unavailable, the best sentences are quoted word for word.",
  },
  {
    title: "Check",
    where: "TypeScript",
    body: "Every sentence in the answer is compared with the passage it cites: the share of its key words and every number that actually appear there. Sentences under half are flagged in the interface, so you know which claims to read in the original.",
  },
];

export default function HowItWorks() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => { api.stats().then(setStats).catch(() => {}); }, []);
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6">
      <h1 className="text-[32px] font-bold tracking-[-0.025em] text-ink">How it works</h1>
      <p className="mt-2 max-w-[42rem] text-[15.5px] leading-relaxed text-ink-2">
        RegCopilot is retrieval-augmented generation built for one job: answering compliance questions from the regulator’s own words,
        and showing exactly which words. Here is the path from a circular on rbi.org.in to a cited sentence on your screen.
      </p>
      {stats && (
        <p className="num mt-4 text-[14px] text-ink-2">
          Current index: <b className="text-ink">{fmtInt(stats.documents)}</b> documents, <b className="text-ink">{fmtInt(stats.chunks)}</b> passages, issued between {fmtDate(stats.oldest)} and {fmtDate(stats.newest)}. Built {fmtDate(stats.built_at.slice(0, 10))}.
        </p>
      )}
      <ol className="relative mt-10 space-y-0">
        {STEPS.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[2.5rem_1fr] gap-x-5 sm:grid-cols-[2.5rem_11rem_1fr]">
            <div className="flex flex-col items-center">
              <span className="num grid h-9 w-9 place-items-center rounded-full border border-rule-strong bg-sheet text-[14px] font-bold text-ink">{i + 1}</span>
              {i < STEPS.length - 1 && <span className="w-px flex-1 bg-rule-strong" aria-hidden />}
            </div>
            <div className="pt-1.5 pb-2 sm:pb-10">
              <h2 className="text-[17px] font-semibold text-ink">{s.title}</h2>
              <p className="text-[12.5px] text-ink-3">{s.where}</p>
            </div>
            <p className="col-start-2 pb-10 text-[15px] leading-relaxed text-ink-2 sm:col-start-3 sm:pt-1.5">{s.body}</p>
          </li>
        ))}
      </ol>
      <section className="mt-6 grid gap-4 rounded-2xl border border-rule bg-sheet p-6 sm:grid-cols-2">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">Why not just ask a chatbot?</h2>
          <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">
            General chatbots answer from memory, which is months out of date and can’t point to a paragraph. Regulation changes weekly,
            and a compliance answer is only useful if you can show where it came from.
          </p>
        </div>
        <div>
          <h2 className="text-[16px] font-semibold text-ink">What it won’t do</h2>
          <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">
            It doesn’t give legal advice, it only knows the documents in the library, and a missing circular means a missing answer.
            Always read the original before acting on anything.
          </p>
        </div>
      </section>
    </div>
  );
}
