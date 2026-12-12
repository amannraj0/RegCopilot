import { motion, useScroll, useSpring } from "motion/react";
import { useRef } from "react";

import { EASE, Reveal } from "../components/motion";
import { PageHeader } from "../components/PageHeader";

import { useStats } from "../lib/api";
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
  const stats = useStats();
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 70%", "end 60%"] });
  const scaleY = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });
  return (
    <div>
      <PageHeader title="How it works" lead={<>RegCopilot is retrieval-augmented generation built for one job: answering compliance questions from the regulator’s own words,
        and showing exactly which words. Here is the path from a circular on rbi.org.in to a cited sentence on your screen.</>}>
        {stats && (
          <p className="num mt-5 text-[14px] text-ink-2">
            Current index: <b className="text-ink">{fmtInt(stats.documents)}</b> documents, <b className="text-ink">{fmtInt(stats.chunks)}</b> passages, issued between {fmtDate(stats.oldest)} and {fmtDate(stats.newest)}. Built {fmtDate(stats.built_at.slice(0, 10))}.
          </p>
        )}
      </PageHeader>
      <div className="mx-auto max-w-[1000px] px-5">
        <ol ref={ref} className="relative mt-6">
          <div aria-hidden className="absolute top-2 bottom-10 left-[1.15rem] w-px bg-rule-strong">
            <motion.div className="h-full w-full origin-top bg-gradient-brand" style={{ scaleY }} />
          </div>
          {STEPS.map((s, i) => (
            <motion.li key={s.title} initial={{ opacity: 0, x: 18 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.6, ease: EASE }} className="relative grid grid-cols-[2.5rem_1fr] gap-x-5 pb-10 sm:grid-cols-[2.5rem_12rem_1fr]">
              <span className="num relative z-10 grid h-9 w-9 place-items-center rounded-full border border-rule-strong bg-sheet text-[14px] font-bold text-ink shadow-sheet">{i + 1}</span>
              <div className="pt-1">
                <h2 className="font-display text-[19px] font-bold tracking-[-0.015em] text-ink">{s.title}</h2>
                <p className="text-[12.5px] text-ink-3">{s.where}</p>
              </div>
              <p className="col-start-2 mt-2 rounded-2xl border border-rule bg-sheet p-4 text-[15px] leading-relaxed text-ink-2 sm:col-start-3 sm:mt-0">{s.body}</p>
            </motion.li>
          ))}
        </ol>
        <Reveal>
          <section className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-3xl border border-rule bg-sheet p-6">
              <h2 className="font-display text-[18px] font-bold text-ink">Why not just ask a chatbot?</h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">
                General chatbots answer from memory, which is months out of date and can’t point to a paragraph. Regulation changes weekly,
                and a compliance answer is only useful if you can show where it came from.
              </p>
            </div>
            <div className="rounded-3xl border border-rule bg-sheet p-6">
              <h2 className="font-display text-[18px] font-bold text-ink">What it won’t do</h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">
                It doesn’t give legal advice, it only knows the documents in the library, and a missing circular means a missing answer.
                Always read the original before acting on anything.
              </p>
            </div>
          </section>
        </Reveal>
      </div>
    </div>
  );
}
