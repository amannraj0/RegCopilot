import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, Check, CircleAlert, Clipboard, RotateCcw, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";

import { AnswerText } from "../components/AnswerText";
import { AskBox } from "../components/AskBox";
import { RegBadge } from "../components/Badges";
import { EASE, rise, stagger } from "../components/motion";
import { SourcePane } from "../components/SourcePane";
import { type AskDone, type Filters, type Source, api, ask, useStats } from "../lib/api";
import { fmtDate, fmtInt, store } from "../lib/format";
import Home from "./Home";

type Phase = "idle" | "retrieving" | "writing" | "done" | "error";

interface Result {
  question: string;
  sources: Source[];
  retrievalMs: number;
  text: string;
  done?: AskDone;
}

function useMedia(q: string) {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [q]);
  return m;
}

export default function AskPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const only = params.get("doc") ?? "";
  const [draft, setDraft] = useState(q);
  const [filters, setFilters] = useState<Filters>(() => ({ ...store.get<Filters>("rc-filters", {}), doc_ids: only ? [only] : [] }));
  const [generate, setGenerate] = useState(() => store.get("rc-generate", true));
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState(1);
  const [sheet, setSheet] = useState(false);
  const [onlyTitle, setOnlyTitle] = useState("");
  const abort = useRef<AbortController | null>(null);
  const wide = useMedia("(min-width: 1024px)");

  useEffect(() => {
    store.set("rc-filters", { ...filters, doc_ids: [] });
  }, [filters]);
  useEffect(() => {
    store.set("rc-generate", generate);
  }, [generate]);
  useEffect(() => {
    if (only) api.document(only).then((d) => setOnlyTitle(d.title)).catch(() => {});
  }, [only]);

  const run = useCallback(async (question: string) => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setPhase("retrieving");
    setError("");
    setActive(1);
    setResult({ question, sources: [], retrievalMs: 0, text: "" });
    const history = store.get<string[]>("rc-history", []).filter((h) => h !== question);
    store.set("rc-history", [question, ...history].slice(0, 8));
    try {
      await ask(question, filters, generate, {
        onSources: (sources, retrievalMs) => {
          setResult((r) => (r ? { ...r, sources, retrievalMs } : r));
          setPhase("writing");
        },
        onToken: (t) => setResult((r) => (r ? { ...r, text: r.text + t } : r)),
        onDone: (done) => {
          setResult((r) => (r ? { ...r, done } : r));
          setPhase("done");
        },
      }, ac.signal);
    } catch (e) {
      if (ac.signal.aborted) return;
      setError((e as Error).message || "Something went wrong.");
      setPhase("error");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, generate]);

  useEffect(() => {
    setDraft(q);
    if (q) run(q);
    else {
      abort.current?.abort();
      setResult(null);
      setPhase("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const submit = (text = draft) => {
    const t = text.trim();
    if (t.length < 3) return;
    if (t === q) run(t);
    else setParams(only ? { q: t, doc: only } : { q: t });
  };
  const stop = () => {
    abort.current?.abort();
    setPhase("done");
  };
  const select = (n: number) => {
    setActive(n);
    if (!wide) setSheet(true);
  };

  const box = (
    <AskBox value={draft} onChange={setDraft} onSubmit={() => submit()} busy={phase === "retrieving" || phase === "writing"} onStop={stop}
      filters={filters} setFilters={(f) => { setFilters(f); if (!f.doc_ids?.length && only) setParams(q ? { q } : {}); }}
      generate={generate} setGenerate={setGenerate} onlyTitle={onlyTitle} large={!result} />
  );

  if (!result) return <Home box={box} onPick={(t) => { setDraft(t); submit(t); }} />;

  const sources = result.sources;
  return (
    <div className="relative mx-auto max-w-[1320px] px-4 sm:px-5">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section className="min-w-0 py-6" aria-live="polite" aria-busy={phase === "retrieving" || phase === "writing"}>
          {box}
          <motion.h1 key={result.question} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}
            className="mt-9 font-display text-[26px] leading-[1.15] font-bold tracking-[-0.025em] text-balance text-ink sm:text-[30px]">
            {result.question}
          </motion.h1>
          <Progress phase={phase} result={result} />
          <div className="mt-6 min-h-[6rem]">
            {phase === "retrieving" && <Skeleton />}
            {phase === "error" && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn-soft p-4 text-[14.5px] text-ink">
                <CircleAlert size={18} className="mt-0.5 shrink-0 text-warn" />
                <div>
                  <p className="font-semibold">The question didn’t go through.</p>
                  <p className="mt-0.5 text-ink-2">{error}</p>
                  <button type="button" onClick={() => run(result.question)} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-accent"><RotateCcw size={14} /> Try again</button>
                </div>
              </motion.div>
            )}
            {(result.text || phase === "writing") && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}
                className={`rounded-3xl border p-5 sm:p-6 ${result.done?.mode === "abstain" ? "border-warn/30 bg-warn-soft/50" : "border-rule bg-sheet shadow-sheet"}`}>
                <AnswerText text={result.text} active={active} onSelect={select} sources={sources.length} streaming={phase === "writing"} />
                {result.done && <Verification done={result.done} text={result.text} sources={sources} />}
              </motion.div>
            )}
          </div>
          {sources.length > 0 && <SourceList sources={sources} active={active} onSelect={select} />}
        </section>
        {wide && sources.length > 0 && (
          <motion.aside initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.55, ease: EASE }}
            className="sticky top-[5.5rem] my-6 h-[calc(100dvh-7rem)] overflow-hidden rounded-3xl border border-rule bg-sheet shadow-glow">
            <AnimatePresence mode="wait">
              <motion.div key={active} className="h-full" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }}>
                <SourcePane sources={sources} active={active} setActive={setActive} answer={result.text} />
              </motion.div>
            </AnimatePresence>
          </motion.aside>
        )}
      </div>
      {!wide && (
        <Dialog.Root open={sheet} onOpenChange={setSheet}>
          <AnimatePresence>
            {sheet && (
              <Dialog.Portal forceMount>
                <Dialog.Overlay asChild forceMount>
                  <motion.div className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
                </Dialog.Overlay>
                <Dialog.Content asChild forceMount>
                  <motion.div className="fixed inset-x-0 bottom-0 z-50 h-[86dvh] overflow-hidden rounded-t-3xl border-t border-rule bg-sheet shadow-sheet"
                    initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 320, damping: 34 }}>
                    <Dialog.Title className="sr-only">Source {active}</Dialog.Title>
                    <Dialog.Close className="absolute top-3 right-3 z-10 rounded-full bg-sunk p-1.5 text-ink-2" aria-label="Close source"><X size={16} /></Dialog.Close>
                    <div className="mx-auto mt-2 h-1.5 w-11 rounded-full bg-rule-strong" aria-hidden />
                    <div className="h-[calc(100%-14px)]">
                      <SourcePane sources={sources} active={active} setActive={setActive} answer={result.text} />
                    </div>
                  </motion.div>
                </Dialog.Content>
              </Dialog.Portal>
            )}
          </AnimatePresence>
        </Dialog.Root>
      )}
    </div>
  );
}

/** Live steps: what the system is doing right now, then a summary once it's done. */
function Progress({ phase, result }: { phase: Phase; result: Result }) {
  const stats = useStats();
  const d = result.done;
  const steps = [
    { key: "search", label: phase === "retrieving" ? `Searching ${stats ? fmtInt(stats.chunks) : ""} passages` : `Found ${result.sources.length} passages in ${result.retrievalMs} ms` },
    { key: "write", label: d ? (d.mode === "generative" ? `Written by ${d.model}` : d.mode === "extractive" ? "Quoted from the sources" : "No answer in the library") : "Writing the answer" },
    { key: "check", label: d ? (d.mode === "abstain" ? "Declined rather than guess" : "Citations checked") : "Checking citations" },
  ];
  const state = (i: number) => {
    if (phase === "error") return "idle";
    if (i === 0) return phase === "retrieving" ? "active" : "done";
    if (i === 1) return phase === "retrieving" ? "idle" : phase === "writing" ? "active" : "done";
    return d ? "done" : "idle";
  };
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-[12.5px]">
      {steps.map((s, i) => {
        const st = state(i);
        return (
          <motion.span key={s.key} layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition-colors ${
              st === "done" ? "bg-ok-soft text-ok" : st === "active" ? "bg-accent-soft text-accent" : "bg-sunk text-ink-3"}`}>
            {st === "done" ? <BadgeCheck size={13} /> : <span className={`h-1.5 w-1.5 rounded-full ${st === "active" ? "animate-pulse bg-accent" : "bg-ink-3/40"}`} />}
            <span className="num">{s.label}</span>
          </motion.span>
        );
      })}
      {d && <span className="num ml-1 text-ink-3">{(d.ms / 1000).toFixed(1)} s{d.cached ? " · cached" : ""}</span>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3 rounded-3xl border border-rule bg-sheet p-6" aria-hidden>
      {[92, 100, 84, 96, 60].map((w, i) => <div key={i} className="shimmer h-3.5 rounded-full" style={{ width: `${w}%` }} />)}
    </div>
  );
}

function Verification({ done, text, sources }: { done: AskDone; text: string; sources: Source[] }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const cited = done.verification.filter((c) => c.cites.length);
  const weak = cited.filter((c) => !c.ok);
  const copy = async () => {
    const refs = sources.map((s) => `[${s.n}] ${s.title}${s.number ? ` (${s.number})` : ""}, ${fmtDate(s.date)} — ${s.url}`).join("\n");
    try {
      await navigator.clipboard.writeText(`${text}\n\nSources:\n${refs}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard blocked */ }
  };
  if (done.mode === "abstain") {
    return <p className="mt-4 text-[14px] text-ink-2">The closest passages are listed below in case they help.</p>;
  }
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-5 border-t border-rule pt-4">
      <div className="flex flex-wrap items-center gap-2">
        {cited.length > 0 && (weak.length === 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-ok-soft px-2.5 py-1 text-[13px] font-semibold text-ok">
            <ShieldCheck size={15} /> {done.mode === "extractive" ? "Quoted word for word" : `All ${cited.length} cited sentences match their source`}
          </span>
        ) : (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
            className="inline-flex items-center gap-1.5 rounded-lg bg-warn-soft px-2.5 py-1 text-[13px] font-semibold text-warn">
            <CircleAlert size={15} /> {weak.length} of {cited.length} cited sentences only partly match · check them
          </button>
        ))}
        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-medium text-ink-2 hover:bg-sunk hover:text-ink">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={copied ? "y" : "n"} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}>
              {copied ? <Check size={14} /> : <Clipboard size={14} />}
            </motion.span>
          </AnimatePresence>
          {copied ? "Copied" : "Copy with sources"}
        </button>
      </div>
      <AnimatePresence>
        {open && weak.length > 0 && (
          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="mt-3 space-y-2 overflow-hidden rounded-xl border border-rule bg-sunk/60 p-3 text-[13.5px]">
            {weak.map((w) => (
              <li key={w.sentence} className="flex gap-3">
                <span className="num shrink-0 font-semibold text-warn">{Math.round((w.support ?? 0) * 100)}%</span>
                <span className="text-ink-2">{w.sentence}</span>
              </li>
            ))}
            <li className="pt-1 text-[12.5px] text-ink-3">The percentage is the share of the sentence’s key words and numbers that appear in the cited passage.</li>
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function SourceList({ sources, active, onSelect }: { sources: Source[]; active: number; onSelect: (n: number) => void }) {
  return (
    <section className="mt-10 pb-10">
      <h2 className="mb-3 font-display text-[18px] font-bold tracking-[-0.015em] text-ink">Sources</h2>
      <motion.ol variants={stagger} initial="hidden" animate="show" className="space-y-2">
        {sources.map((s) => (
          <motion.li key={`${s.chunk}-${s.n}`} variants={rise}>
            <button type="button" onClick={() => onSelect(s.n)} aria-current={active === s.n}
              className={`group relative flex w-full gap-3 rounded-2xl border p-3.5 text-left transition-all ${active === s.n ? "border-accent/60 bg-accent-soft/50 shadow-glow" : "border-rule bg-sheet hover:-translate-y-0.5 hover:border-rule-strong"}`}>
              <span className={`num grid h-7 min-w-7 shrink-0 place-items-center rounded-lg px-1.5 text-[12px] font-bold transition-colors ${active === s.n ? "bg-gradient-brand text-white" : "bg-sunk text-ink-2"}`}>{s.n}</span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[14.5px] leading-snug font-medium text-ink">{s.title}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-ink-3">
                  <RegBadge r={s.regulator} />
                  <time className="num">{fmtDate(s.date)}</time>
                  {s.path && <span className="truncate">· {s.path.split(" › ").slice(-1)[0]}</span>}
                  {s.para && <span className="num">· ¶ {s.para}</span>}
                </span>
              </span>
            </button>
          </motion.li>
        ))}
      </motion.ol>
    </section>
  );
}
