import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUp, Check, CircleAlert, Clipboard, History, Quote, RotateCcw, ShieldCheck, Sparkles, Square, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { AnswerText } from "../components/AnswerText";
import { RegBadge } from "../components/Badges";
import { ActiveFilters, FilterButton } from "../components/Filters";
import { SourcePane } from "../components/SourcePane";
import { type AskDone, type DocMeta, type Filters, type Source, api, ask, sourceNames, useStats } from "../lib/api";
import { EXAMPLES } from "../lib/examples";
import { KIND_LABEL, fmtDate, fmtInt, store } from "../lib/format";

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
    // filters and generate are read at call time on purpose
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
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section className="min-w-0 py-6" aria-live="polite" aria-busy={phase === "retrieving" || phase === "writing"}>
          {box}
          <h1 className="mt-8 text-[24px] leading-tight font-semibold tracking-[-0.015em] text-balance text-ink sm:text-[27px]">{result.question}</h1>
          <StatusLine phase={phase} result={result} />
          <div className="mt-5 min-h-[6rem]">
            {phase === "retrieving" && <Skeleton />}
            {phase === "error" && (
              <div className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn-soft p-4 text-[14.5px] text-ink">
                <CircleAlert size={18} className="mt-0.5 shrink-0 text-warn" />
                <div>
                  <p className="font-semibold">The question didn’t go through.</p>
                  <p className="mt-0.5 text-ink-2">{error}</p>
                  <button type="button" onClick={() => run(result.question)} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-accent"><RotateCcw size={14} /> Try again</button>
                </div>
              </div>
            )}
            {(result.text || phase === "writing") && (
              <AnswerText text={result.text} active={active} onSelect={select} sources={sources.length} streaming={phase === "writing"} />
            )}
          </div>
          {result.done && <Verification done={result.done} text={result.text} sources={sources} />}
          {sources.length > 0 && (
            <SourceList sources={sources} active={active} onSelect={select} />
          )}
        </section>
        {wide && sources.length > 0 && (
          <aside className="sticky top-[4.5rem] my-6 h-[calc(100dvh-6rem)] overflow-hidden rounded-2xl border border-rule bg-sheet shadow-sheet">
            <SourcePane sources={sources} active={active} setActive={setActive} answer={result.text} />
          </aside>
        )}
      </div>
      {!wide && (
        <Dialog.Root open={sheet} onOpenChange={setSheet}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/30" />
            <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 h-[85dvh] overflow-hidden rounded-t-2xl border-t border-rule bg-sheet shadow-sheet">
              <Dialog.Title className="sr-only">Source {active}</Dialog.Title>
              <Dialog.Close className="absolute top-3 right-3 z-10 rounded-full bg-sunk p-1.5 text-ink-2" aria-label="Close source"><X size={16} /></Dialog.Close>
              <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-rule-strong" aria-hidden />
              <div className="h-[calc(100%-12px)]">
                <SourcePane sources={sources} active={active} setActive={setActive} answer={result.text} />
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </div>
  );
}

function AskBox({ value, onChange, onSubmit, busy, onStop, filters, setFilters, generate, setGenerate, onlyTitle, large }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; busy: boolean; onStop: () => void;
  filters: Filters; setFilters: (f: Filters) => void; generate: boolean; setGenerate: (g: boolean) => void; onlyTitle: string; large: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const stats = useStats();
  const names = sourceNames(stats);
  const canWrite = stats?.generation !== false;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "TEXTAREA" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
      className="rounded-2xl border border-rule-strong bg-sheet shadow-sheet transition-colors focus-within:border-accent">
      <label htmlFor="question" className="sr-only">Your question</label>
      <textarea id="question" ref={ref} rows={1} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={large} maxLength={500}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSubmit(); } }}
        placeholder={`Ask about any ${names} circular or direction…`}
        className={`block w-full resize-none bg-transparent focus-visible:outline-none px-4 pt-4 text-ink outline-none placeholder:text-ink-3 ${large ? "min-h-[84px] text-[18px] leading-relaxed" : "text-[16px] leading-normal"}`} />
      <div className="flex flex-wrap items-center gap-2 px-2.5 pt-1 pb-2.5">
        <FilterButton value={filters} onChange={setFilters} />
        {canWrite ? <div className="inline-flex rounded-lg bg-sunk p-0.5 text-[13px] font-medium" role="radiogroup" aria-label="Answer style">
          <button type="button" role="radio" aria-checked={generate} onClick={() => setGenerate(true)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 ${generate ? "bg-sheet text-ink shadow-sm" : "text-ink-3 hover:text-ink"}`}>
            <Sparkles size={14} /> Written answer
          </button>
          <button type="button" role="radio" aria-checked={!generate} onClick={() => setGenerate(false)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 ${!generate ? "bg-sheet text-ink shadow-sm" : "text-ink-3 hover:text-ink"}`}>
            <Quote size={14} /> Quotes only
          </button>
        </div> : <span className="inline-flex items-center gap-1.5 px-1 text-[13px] text-ink-3"><Quote size={14} /> Answers quote the circulars word for word</span>}
        <div className="ml-auto">
          {busy ? (
            <button type="button" onClick={onStop} className="grid h-9 w-9 place-items-center rounded-xl bg-ink text-paper" aria-label="Stop"><Square size={13} fill="currentColor" /></button>
          ) : (
            <button type="submit" disabled={value.trim().length < 3} aria-label="Ask"
              className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-ink transition-opacity disabled:opacity-35"><ArrowUp size={18} strokeWidth={2.5} /></button>
          )}
        </div>
      </div>
      <div className="px-3 pb-2.5 empty:hidden"><ActiveFilters value={filters} onChange={setFilters} docTitle={onlyTitle} /></div>
    </form>
  );
}

function Home({ box, onPick }: { box: React.ReactNode; onPick: (q: string) => void }) {
  const stats = useStats();
  const [latest, setLatest] = useState<DocMeta[]>([]);
  const history = useMemo(() => store.get<string[]>("rc-history", []), []);
  useEffect(() => {
    const ac = new AbortController();
    api.documents({ limit: 6 }, ac.signal).then((r) => setLatest(r.items)).catch(() => {});
    return () => ac.abort();
  }, []);
  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
      <div className="mx-auto max-w-[760px] pt-[9vh] pb-16">
        <h1 className="text-[40px] leading-[1.05] font-bold tracking-[-0.03em] text-ink sm:text-[56px]">Ask the circulars.</h1>
        <p className="mt-4 max-w-[38rem] text-[17px] leading-relaxed text-ink-2">
          {stats ? <><span className="num font-semibold text-ink">{fmtInt(stats.documents)}</span> {sourceNames(stats)} circulars and directions, searched in full. </> : "Regulatory circulars, searched in full. "}
          Every answer points to the paragraph it came from, and every citation is checked against that paragraph.
        </p>
        <div className="mt-8">{box}</div>
        <div className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <div>
            <h2 className="mb-2 text-[13.5px] font-semibold text-ink">Try one of these</h2>
            <ul className="space-y-0.5">
              {EXAMPLES.map((e) => (
                <li key={e}>
                  <button type="button" onClick={() => onPick(e)} className="w-full rounded-lg px-2 py-1.5 -mx-2 text-left text-[14.5px] leading-snug text-ink-2 hover:bg-sunk hover:text-ink">{e}</button>
                </li>
              ))}
            </ul>
          </div>
          {history.length > 0 && (
            <div>
              <h2 className="mb-2 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink"><History size={14} /> Your recent questions</h2>
              <ul className="space-y-0.5">
                {history.slice(0, 5).map((e) => (
                  <li key={e}>
                    <button type="button" onClick={() => onPick(e)} className="w-full truncate rounded-lg px-2 py-1.5 -mx-2 text-left text-[14.5px] text-ink-2 hover:bg-sunk hover:text-ink">{e}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      {latest.length > 0 && (
        <section className="mx-auto max-w-[1100px] border-t border-rule pt-8 pb-20">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-[17px] font-semibold text-ink">Latest in the library</h2>
            <Link to="/library" className="text-[14px] font-medium text-accent hover:underline">All {stats ? fmtInt(stats.documents) : ""} documents</Link>
          </div>
          <ul className="grid gap-px overflow-hidden rounded-xl border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((d) => (
              <li key={d.id} className="bg-sheet">
                <Link to={`/library/${d.id}`} className="block h-full p-4 hover:bg-sunk">
                  <div className="flex items-center gap-2 text-[12.5px]">
                    <RegBadge r={d.regulator} />
                    <span className="text-ink-3">{KIND_LABEL[d.kind]}</span>
                    <time className="num ml-auto text-ink-3">{fmtDate(d.date)}</time>
                  </div>
                  <p className="mt-2 line-clamp-3 text-[14.5px] leading-snug font-medium text-ink">{d.title}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function StatusLine({ phase, result }: { phase: Phase; result: Result }) {
  const d = result.done;
  let text = "Searching the circulars…";
  if (phase === "writing") text = `Found ${result.sources.length} passages in ${result.retrievalMs} ms · writing the answer…`;
  if (d) {
    const how = d.mode === "generative" ? `written by ${d.model}` : d.mode === "extractive" ? "quoted from the sources" : "no answer in the sources";
    text = `${result.sources.length} passages · ${how} · ${(d.ms / 1000).toFixed(1)} s${d.cached ? " · cached" : ""}`;
  }
  return <p className="num mt-2 text-[13px] text-ink-3">{text}</p>;
}

function Skeleton() {
  return (
    <div className="space-y-2.5" aria-hidden>
      {[92, 100, 84, 96, 60].map((w, i) => (
        <div key={i} className="h-3.5 animate-pulse rounded bg-sunk" style={{ width: `${w}%`, animationDelay: `${i * 90}ms` }} />
      ))}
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
    <div className="mt-6">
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
          {copied ? <Check size={14} /> : <Clipboard size={14} />} {copied ? "Copied" : "Copy with sources"}
        </button>
      </div>
      {open && weak.length > 0 && (
        <ul className="mt-3 space-y-2 rounded-xl border border-rule bg-sheet p-3 text-[13.5px]">
          {weak.map((w) => (
            <li key={w.sentence} className="flex gap-3">
              <span className="num shrink-0 font-semibold text-warn">{Math.round((w.support ?? 0) * 100)}%</span>
              <span className="text-ink-2">{w.sentence}</span>
            </li>
          ))}
          <li className="pt-1 text-[12.5px] text-ink-3">The percentage is the share of the sentence’s key words and numbers that appear in the cited passage.</li>
        </ul>
      )}
      {done.mode === "extractive" && done.fallback_reason && done.fallback_reason !== "no model configured" && (
        <p className="mt-2 text-[12.5px] text-ink-3">The writing model was unavailable, so these are direct quotes.</p>
      )}
    </div>
  );
}

function SourceList({ sources, active, onSelect }: { sources: Source[]; active: number; onSelect: (n: number) => void }) {
  return (
    <section className="mt-10 pb-10">
      <h2 className="mb-3 text-[15px] font-semibold text-ink">Sources</h2>
      <ol className="space-y-1.5">
        {sources.map((s) => (
          <li key={s.n}>
            <button type="button" onClick={() => onSelect(s.n)} aria-current={active === s.n}
              className={`flex w-full gap-3 rounded-xl border p-3 text-left transition-colors ${active === s.n ? "border-accent bg-accent-soft/60" : "border-rule bg-sheet hover:border-rule-strong"}`}>
              <span className={`num grid h-6 min-w-6 shrink-0 place-items-center rounded-md px-1.5 text-[12px] font-bold ${active === s.n ? "bg-accent text-accent-ink" : "bg-sunk text-ink-2"}`}>{s.n}</span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[14.5px] leading-snug font-medium text-ink">{s.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-ink-3">
                  <RegBadge r={s.regulator} />
                  <time className="num">{fmtDate(s.date)}</time>
                  {s.path && <span className="truncate">· {s.path.split(" › ").slice(-1)[0]}</span>}
                  {s.para && <span className="num">· ¶ {s.para}</span>}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
