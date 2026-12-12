import { motion } from "motion/react";
import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";

import { CountUp, EASE, Reveal } from "../components/motion";
import { PageHeader } from "../components/PageHeader";
import { type EvalReport, type EvalRow, type Stats, api } from "../lib/api";
import { fmtDate, fmtInt } from "../lib/format";

const METHODS: { key: string; label: string; note: string }[] = [
  { key: "bm25", label: "Keyword (BM25)", note: "Exact words only" },
  { key: "dense", label: "Meaning (embeddings)", note: "Similar meaning, no exact match needed" },
  { key: "hybrid_no_mmr", label: "Hybrid", note: "Both lists fused with RRF" },
  { key: "hybrid", label: "Hybrid + diversity", note: "What the app uses: RRF, then MMR" },
];
const METRICS: { key: keyof EvalRow; label: string; help: string }[] = [
  { key: "recall@5", label: "Recall at 5", help: "Share of questions whose answering document is in the top 5." },
  { key: "mrr@10", label: "Mean reciprocal rank", help: "1 if the right document is first, ½ if second, and so on." },
  { key: "ndcg@10", label: "nDCG at 10", help: "Rank-weighted credit for every right document in the top 10." },
];

function BarChart({ report, metric }: { report: EvalReport; metric: (typeof METRICS)[number] }) {
  const [hover, setHover] = useState<string | null>(null);
  const rows = METHODS.filter((m) => report.summary?.[m.key]).map((m) => ({ ...m, v: (report.summary![m.key] as EvalRow)[metric.key] as number }));
  return (
    <figure className="rounded-3xl border border-rule bg-sheet p-5">
      <figcaption>
        <p className="text-[14.5px] font-semibold text-ink">{metric.label}</p>
        <p className="mt-0.5 text-[12.5px] leading-snug text-ink-3">{metric.help}</p>
      </figcaption>
      <div className="mt-4 space-y-2.5" role="list">
        {rows.map((r) => {
          const shipped = r.key === "hybrid";
          return (
            <div key={r.key} role="listitem" className="relative" onMouseEnter={() => setHover(r.key)} onMouseLeave={() => setHover(null)}>
              <div className="flex items-baseline justify-between text-[12.5px]">
                <span className={shipped ? "font-semibold text-ink" : "text-ink-2"}>{r.label}</span>
                <span className={`num ${shipped ? "font-semibold text-ink" : "text-ink-2"}`}>{r.v.toFixed(3)}</span>
              </div>
              <div className="mt-1 h-2.5 rounded-[3px] bg-sunk">
                <motion.div className={`h-full rounded-[3px] ${shipped ? "bg-gradient-brand" : ""}`} initial={{ width: 0 }} whileInView={{ width: `${Math.max(1, r.v * 100)}%` }}
                  viewport={{ once: true }} transition={{ duration: 1.1, ease: EASE }} style={shipped ? undefined : { background: "var(--ink-3)", opacity: 0.5 }} />
              </div>
              {hover === r.key && (
                <div className="pointer-events-none absolute -top-9 right-0 z-10 rounded-lg border border-rule bg-sheet px-2.5 py-1.5 text-[12px] whitespace-nowrap text-ink shadow-sheet">
                  {r.note} · <span className="num font-semibold">{(r.v * 100).toFixed(1)}%</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </figure>
  );
}

function Tile({ value, label, sub }: { value: React.ReactNode; label: string; sub?: string }) {
  return (
    <div className="rounded-3xl border border-rule bg-sheet p-5">
      <p className="font-display text-[34px] leading-none font-bold tracking-[-0.03em] text-ink">{value}</p>
      <p className="mt-2 text-[13.5px] font-medium text-ink">{label}</p>
      {sub && <p className="mt-0.5 text-[12.5px] text-ink-3">{sub}</p>}
    </div>
  );
}

export default function Quality() {
  const [report, setReport] = useState<EvalReport | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    api.eval().then(setReport).catch(() => setReport({}));
    api.stats().then(setStats).catch(() => {});
  }, []);
  const s = report?.summary;
  const hybrid = s?.hybrid as EvalRow | undefined;
  const ab = s?.abstention;
  return (
    <div>
    <PageHeader title="How good is the search?" lead={<>An answer is only as good as the passages it is built from. Every library refresh re-runs a fixed set of
        hand-written questions, each with the document that answers it, and scores four ways of searching. These numbers are from the last run{report?.generated_at ? `, on ${fmtDate(report.generated_at.slice(0, 10), true)}` : ""}.</>} />
    <div className="mx-auto max-w-[1180px] px-5 pb-10">
      {report && !s && <p className="mt-10 text-ink-2">The evaluation report hasn’t been generated yet.</p>}
      {s && hybrid && (
        <>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile value={<CountUp to={hybrid["recall@5"] * 100} format={(n) => `${Math.round(n)}%`} />} label="Right document in the top 5" sub={`${ab?.answerable_questions ?? "–"} questions`} />
            <Tile value={ab?.declined_when_unanswerable != null ? <CountUp to={ab.declined_when_unanswerable * 100} format={(n) => `${Math.round(n)}%`} /> : "–"} label="Declined when the answer isn’t there" sub={`${ab?.unanswerable_questions ?? "–"} trick questions`} />
            <Tile value={`${hybrid.p50_ms} ms`} label="Typical search time" sub={`95th percentile ${hybrid.p95_ms} ms`} />
            <Tile value={stats ? <CountUp to={stats.chunks} /> : "–"} label="Passages searched" sub={stats ? `from ${fmtInt(stats.documents)} documents` : undefined} />
          </div>
          <div className="mt-10 flex items-baseline justify-between">
            <h2 className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">Four ways to search, compared</h2>
            <button type="button" onClick={() => setTable((t) => !t)} className="text-[13.5px] font-medium text-accent hover:underline">{table ? "Show charts" : "Show as table"}</button>
          </div>
          {table ? (
            <div className="mt-4 overflow-x-auto rounded-3xl border border-rule bg-sheet">
              <table className="num w-full text-left text-[13.5px]">
                <thead className="border-b border-rule text-ink-3"><tr><th className="px-4 py-2.5 font-medium">Method</th>{["Recall@1", "Recall@5", "Recall@10", "MRR@10", "nDCG@10", "p50 ms"].map((h) => <th key={h} className="px-4 py-2.5 text-right font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-rule">
                  {METHODS.filter((m) => s[m.key]).map((m) => {
                    const r = s[m.key] as EvalRow;
                    return (
                      <tr key={m.key} className={m.key === "hybrid" ? "font-semibold text-ink" : "text-ink-2"}>
                        <td className="px-4 py-2.5">{m.label}</td>
                        {[r["recall@1"], r["recall@5"], r["recall@10"], r["mrr@10"], r["ndcg@10"]].map((v, i) => <td key={i} className="px-4 py-2.5 text-right">{v.toFixed(3)}</td>)}
                        <td className="px-4 py-2.5 text-right">{r.p50_ms}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-3">{METRICS.map((m) => <BarChart key={m.key} report={report!} metric={m} />)}</div>
          )}
          {s.comparison && Object.keys(s.comparison).length > 0 && (
            <div className="mt-6 rounded-3xl border border-rule bg-sheet p-4 text-[14px] text-ink-2">
              <p className="font-semibold text-ink">Against a larger embedding model</p>
              {Object.entries(s.comparison).map(([name, r]) => (
                <p key={name} className="mt-1">
                  <span className="font-medium text-ink">{name}</span> ({r.params} parameters, meaning-only) reaches recall@5 of <span className="num font-semibold text-ink">{r["recall@5"]?.toFixed(3)}</span>
                  {" "}against <span className="num font-semibold text-ink">{(s.dense as EvalRow)["recall@5"].toFixed(3)}</span> for the 8M-parameter static model this app ships, which runs in a serverless function with no GPU.
                </p>
              ))}
            </div>
          )}
          {report.questions && report.questions.length > 0 && (
            <>
              <h2 className="mt-14 font-display text-[24px] font-bold tracking-[-0.02em] text-ink">Every test question</h2>
              <p className="mt-1 text-[14px] text-ink-2">With the hybrid + diversity method. A tick means the answering document was in the top 5.</p>
              <div className="mt-4 overflow-x-auto rounded-3xl border border-rule bg-sheet">
                <table className="w-full text-left text-[13.5px]">
                  <thead className="border-b border-rule text-ink-3"><tr><th className="w-10 px-4 py-2.5 font-medium"><span className="sr-only">Found</span></th><th className="px-2 py-2.5 font-medium">Question</th><th className="px-4 py-2.5 text-right font-medium">Rank</th></tr></thead>
                  <tbody className="divide-y divide-rule">
                    {report.questions.map((q) => {
                      const rank = q["mrr@10"] ? Math.round(1 / q["mrr@10"]) : null;
                      return (
                        <tr key={q.id}>
                          <td className="px-4 py-2">{q["recall@5"] ? <Check size={16} className="text-ok" aria-label="Found" /> : <X size={16} className="text-warn" aria-label="Missed" />}</td>
                          <td className="px-2 py-2 text-ink"><Link to={`/?q=${encodeURIComponent(q.question)}`} className="hover:text-accent">{q.question}</Link></td>
                          <td className="num px-4 py-2 text-right text-ink-2">{rank ?? "–"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
    </div>
  );
}
