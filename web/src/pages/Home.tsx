import { AnimatePresence, motion, useInView } from "motion/react";
import {
  ArrowRight, BadgeCheck, BookOpenText, CalendarClock, FileSearch, Gauge, Highlighter, Layers, MessageSquareQuote,
  Search, ShieldQuestion, Sparkles,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { RegBadge } from "../components/Badges";
import { CountUp, EASE, Reveal, Spotlight, rise, stagger } from "../components/motion";
import { type DocMeta, api, sourceNames, useStats } from "../lib/api";
import { EXAMPLE_CHIPS } from "../lib/examples";
import { KIND_LABEL, fmtDate, fmtInt, store } from "../lib/format";

export default function Home({ box, onPick }: { box: ReactNode; onPick: (q: string) => void }) {
  const stats = useStats();
  const [latest, setLatest] = useState<DocMeta[]>([]);
  const [history] = useState(() => store.get<string[]>("rc-history", []));
  useEffect(() => {
    const ac = new AbortController();
    api.documents({ limit: 6 }, ac.signal).then((r) => setLatest(r.items)).catch(() => {});
    return () => ac.abort();
  }, []);
  const names = sourceNames(stats);

  return (
    <div className="relative">
      {/* ------------------------------------------------------------------ hero */}
      <section className="relative isolate overflow-hidden">
        <div className="aurora" aria-hidden><span /><span /><span /></div>
        <div aria-hidden className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,#000_30%,transparent_70%)]" />
        <div className="mx-auto max-w-[1320px] px-5 pt-14 pb-10 sm:pt-20">
          <motion.div variants={stagger} initial="hidden" animate="show" className="mx-auto max-w-[1100px] text-center">
            <motion.div variants={rise} className="inline-flex items-center gap-2 rounded-full border border-rule bg-sheet/70 px-3 py-1 text-[12.5px] font-medium text-ink-2 backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
              </span>
              Live · {stats ? fmtInt(stats.documents) : "450+"} {names} documents · refreshed every Monday
            </motion.div>
            <motion.h1 variants={rise} className="mt-6 font-display text-[42px] leading-[1.02] font-bold tracking-[-0.04em] text-ink sm:text-[62px] lg:text-[78px]">
              Ask India’s banking rules.<br />
              <span className="text-gradient">Get the exact paragraph.</span>
            </motion.h1>
            <motion.p variants={rise} className="mx-auto mt-6 max-w-[620px] text-[17.5px] leading-relaxed text-ink-2">
              RegCopilot reads every RBI circular and Master Direction, answers your question in plain words, and shows the precise
              sentence it came from. If the answer isn’t there, it says so instead of guessing.
            </motion.p>
            <motion.div variants={rise} className="mx-auto mt-9 max-w-[760px] text-left">{box}</motion.div>
            <motion.div variants={rise} className="mx-auto mt-5 flex max-w-[860px] flex-wrap justify-center gap-2">
              <span className="py-1.5 text-[13px] text-ink-3">Try:</span>
              {EXAMPLE_CHIPS.map((e) => (
                <motion.button key={e.q} type="button" onClick={() => onPick(e.q)} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} title={e.q}
                  className="rounded-full border border-rule bg-sheet/70 px-3.5 py-1.5 text-[13px] text-ink-2 backdrop-blur transition-colors hover:border-accent hover:text-ink">
                  {e.label}
                </motion.button>
              ))}
            </motion.div>
            {history.length > 0 && (
              <motion.p variants={rise} className="mt-4 text-[13px] text-ink-3">
                Recently asked: {history.slice(0, 3).map((h, i) => (
                  <button key={h} type="button" onClick={() => onPick(h)} className="underline decoration-rule-strong underline-offset-4 hover:text-ink">
                    {h.length > 48 ? `${h.slice(0, 48)}…` : h}{i < Math.min(history.length, 3) - 1 ? "," : ""}{" "}
                  </button>
                ))}
              </motion.p>
            )}
          </motion.div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ live demo */}
      <section className="mx-auto max-w-[1180px] px-5">
        <Reveal y={40}><DemoWindow /></Reveal>
      </section>

      {/* ------------------------------------------------------------------ numbers */}
      <section className="mx-auto mt-20 max-w-[1180px] px-5">
        <Reveal>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-rule bg-rule lg:grid-cols-5">
            {[
              { v: stats?.documents ?? 480, l: "documents indexed", f: undefined },
              { v: stats?.chunks ?? 9495, l: "passages searched per question", f: undefined },
              { v: 100, l: "right document in the top 5", f: (n: number) => `${Math.round(n)}%` },
              { v: 8, l: "of 8 trick questions declined", f: (n: number) => `${Math.round(n)}/8` },
              { v: 3, l: "milliseconds to search", f: (n: number) => `~${Math.round(n)} ms` },
            ].map((s, i) => (
              <div key={i} className={`bg-sheet px-6 py-7 ${i === 4 ? "col-span-2 lg:col-span-1" : ""}`}>
                <p className="font-display text-[34px] leading-none font-bold tracking-[-0.03em] text-ink"><CountUp to={s.v} format={s.f} /></p>
                <p className="mt-2 text-[13.5px] text-ink-3">{s.l}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ------------------------------------------------------------------ features */}
      <section className="mx-auto mt-28 max-w-[1180px] px-5">
        <Reveal className="max-w-[640px]">
          <h2 className="font-display text-[36px] leading-[1.1] font-bold tracking-[-0.03em] text-ink sm:text-[44px]">Built to be trusted, not just impressive.</h2>
          <p className="mt-4 text-[16.5px] leading-relaxed text-ink-2">A compliance answer is only useful if you can prove where it came from. Every part of RegCopilot is designed around that.</p>
        </Reveal>
        <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }}
          className="mt-10 grid gap-4 md:grid-cols-6">
          <Feature className="md:col-span-4" icon={<MessageSquareQuote size={18} />} title="Every sentence carries a citation"
            body="Answers are written only from the six most relevant passages, and each sentence points to the one it used. Hover a number to open that passage.">
            <CitationVisual />
          </Feature>
          <Feature className="md:col-span-2" icon={<Highlighter size={18} />} title="The exact words, highlighted"
            body="The source opens at the right paragraph with the supporting sentence marked, like a highlighter on paper.">
            <HighlightVisual />
          </Feature>
          <Feature className="md:col-span-2" icon={<BadgeCheck size={18} />} title="It checks its own work"
            body="Each cited sentence is compared with its source. Claims the source doesn’t support are flagged with a score." />
          <Feature className="md:col-span-2" icon={<ShieldQuestion size={18} />} title="Says “I couldn’t find this”"
            body="If nothing in the library is close enough, it declines instead of inventing an answer. Tested on trick questions." />
          <Feature className="md:col-span-2" icon={<CalendarClock size={18} />} title="Fresh every Monday"
            body="A robot reads rbi.org.in weekly, rebuilds the index, re-runs the test set, and only publishes if quality holds." />
          <Feature className="md:col-span-3" icon={<Layers size={18} />} title="Two kinds of search, combined"
            body="Keyword search catches exact terms like “FCNR(B)” or “Rs 50,000”. Meaning search catches paraphrases. The two rankings are fused, then de-duplicated.">
            <FusionVisual />
          </Feature>
          <Feature className="md:col-span-3" icon={<Gauge size={18} />} title="Measured, in public"
            body="A fixed set of hand-written questions scores every search method on each refresh. The numbers are on the Quality page, including where simpler methods win.">
            <BarsVisual />
          </Feature>
        </motion.div>
      </section>

      {/* ------------------------------------------------------------------ pipeline */}
      <section className="mx-auto mt-28 max-w-[1180px] px-5">
        <Reveal className="text-center">
          <h2 className="font-display text-[36px] leading-[1.1] font-bold tracking-[-0.03em] text-ink sm:text-[44px]">From a circular to a cited answer</h2>
          <p className="mx-auto mt-4 max-w-[560px] text-[16.5px] text-ink-2">Four steps, in about a second.</p>
        </Reveal>
        <Pipeline />
        <Reveal className="mt-8 text-center">
          <Link to="/how-it-works" className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-accent hover:gap-2.5 transition-all">
            The full technical walkthrough <ArrowRight size={16} />
          </Link>
        </Reveal>
      </section>

      {/* ------------------------------------------------------------------ latest */}
      {latest.length > 0 && (
        <section className="mx-auto mt-28 max-w-[1180px] px-5">
          <Reveal className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[28px] font-bold tracking-[-0.025em] text-ink">Latest in the library</h2>
              <p className="mt-1 text-[14.5px] text-ink-3">The newest circulars the assistant can already cite.</p>
            </div>
            <Link to="/library" className="inline-flex shrink-0 items-center gap-1.5 text-[14px] font-semibold text-accent">
              All {stats ? fmtInt(stats.documents) : ""} documents <ArrowRight size={15} />
            </Link>
          </Reveal>
          <motion.ul variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((d) => (
              <motion.li key={d.id} variants={rise}>
                <Link to={`/library/${d.id}`} className="group block h-full rounded-2xl border border-rule bg-sheet p-5 transition-all hover:-translate-y-1 hover:border-accent/50 hover:shadow-glow">
                  <div className="flex items-center gap-2 text-[12.5px]">
                    <RegBadge r={d.regulator} />
                    <span className="text-ink-3">{KIND_LABEL[d.kind]}</span>
                    <time className="num ml-auto text-ink-3">{fmtDate(d.date)}</time>
                  </div>
                  <p className="mt-3 line-clamp-3 text-[15px] leading-snug font-medium text-ink">{d.title}</p>
                  <p className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-accent opacity-0 transition-opacity group-hover:opacity-100">Read it <ArrowRight size={14} /></p>
                </Link>
              </motion.li>
            ))}
          </motion.ul>
        </section>
      )}

      {/* ------------------------------------------------------------------ CTA */}
      <section className="mx-auto mt-28 max-w-[1180px] px-5">
        <Reveal>
          <div className="relative overflow-hidden rounded-[28px] bg-gradient-brand px-8 py-14 text-center text-white sm:px-14">
            <div aria-hidden className="bg-grid absolute inset-0 opacity-30" />
            <h2 className="relative font-display text-[34px] leading-tight font-bold tracking-[-0.03em] sm:text-[44px]">Have a compliance question?</h2>
            <p className="relative mx-auto mt-3 max-w-[520px] text-[16.5px] text-white/85">Type it the way you’d ask a colleague. You’ll get the answer and the paragraph to back it up.</p>
            <button type="button" onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); setTimeout(() => document.getElementById("question")?.focus(), 450); }}
              className="relative mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-[15px] font-semibold text-[#1b2a8a] shadow-lg transition-transform hover:-translate-y-0.5">
              <Search size={17} /> Ask a question
            </button>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

/* ====================================================================== pieces */

function Feature({ icon, title, body, children, className = "" }: { icon: ReactNode; title: string; body: string; children?: ReactNode; className?: string }) {
  return (
    <motion.div variants={rise} className={className}>
      <Spotlight className="h-full rounded-3xl border border-rule bg-sheet p-6 transition-colors hover:border-rule-strong">
        <div className="relative">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent">{icon}</span>
          <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-2">{body}</p>
          {children && <div className="mt-5">{children}</div>}
        </div>
      </Spotlight>
    </motion.div>
  );
}

function CitationVisual() {
  const [n, setN] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x % 3) + 1), 1800);
    return () => clearInterval(t);
  }, []);
  const chip = (k: number) => (
    <span className={`num mx-0.5 inline-grid h-5 min-w-5 place-items-center rounded-md px-1 align-middle text-[11px] font-bold transition-colors duration-300 ${n === k ? "bg-accent text-accent-ink" : "bg-accent-soft text-accent"}`}>{k}</span>
  );
  return (
    <div className="rounded-2xl border border-rule bg-sunk/60 p-4 text-[14px] leading-relaxed text-ink-2">
      A banking outlet must serve customers for at least <b className="text-ink">four hours a day</b>{chip(1)}, on at least
      <b className="text-ink"> five days a week</b>{chip(1)}. Below that it counts as a part-time outlet{chip(2)}, and working hours
      must be displayed prominently{chip(3)}.
    </div>
  );
}

function HighlightVisual() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: false, margin: "-40px" });
  return (
    <div ref={ref} className="rounded-2xl border border-rule bg-sunk/60 p-4 font-serif text-[14.5px] leading-[1.7] text-ink">
      <span className="font-sans text-[11.5px] text-ink-3">¶ 4 · Definitions</span>
      <p className="mt-1">‘Banking Outlet’ is a fixed point service delivery unit… where services are provided{" "}
        <mark key={String(inView)} className={`marked text-inherit ${inView ? "draw" : ""}`}>for a minimum of four hours per day for at least five days a week.</mark>
      </p>
    </div>
  );
}

function FusionVisual() {
  const rows = [
    { k: "FCNR(B) premature withdrawal", a: 1, b: 4 },
    { k: "Penalty on early closure", a: 6, b: 1 },
    { k: "Deposit interest rates", a: 3, b: 2 },
  ];
  return (
    <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-2 rounded-2xl border border-rule bg-sunk/60 p-4 text-[13px]">
      <span className="text-ink-3">Passage</span><span className="text-ink-3">Keyword</span><span className="text-ink-3">Meaning</span>
      {rows.map((r, i) => (
        <motion.div key={r.k} className="contents" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.15 * i }}>
          <span className="truncate text-ink">{r.k}</span>
          <span className="num rounded-md bg-sheet px-2 py-0.5 text-center text-ink-2">#{r.a}</span>
          <span className="num rounded-md bg-sheet px-2 py-0.5 text-center text-ink-2">#{r.b}</span>
        </motion.div>
      ))}
      <span className="col-span-3 mt-1 text-[12px] text-ink-3">Reciprocal Rank Fusion rewards passages that rank well in both lists.</span>
    </div>
  );
}

function BarsVisual() {
  const bars = [
    { l: "Keyword", v: 1.0 },
    { l: "Meaning", v: 0.958 },
    { l: "Hybrid", v: 1.0, hi: true },
  ];
  return (
    <div className="space-y-2.5 rounded-2xl border border-rule bg-sunk/60 p-4">
      <p className="text-[12px] text-ink-3">Right document in the top 5 (48 questions)</p>
      {bars.map((b, i) => (
        <div key={b.l} className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-3 text-[12.5px]">
          <span className={b.hi ? "font-semibold text-ink" : "text-ink-2"}>{b.l}</span>
          <div className="h-2 rounded-full bg-sheet">
            <motion.div className={`h-full rounded-full ${b.hi ? "bg-gradient-brand" : "bg-ink-3/50"}`} initial={{ width: 0 }}
              whileInView={{ width: `${b.v * 100}%` }} viewport={{ once: true }} transition={{ duration: 1, ease: EASE, delay: 0.15 * i }} />
          </div>
          <span className="num text-right text-ink-2">{(b.v * 100).toFixed(0)}%</span>
        </div>
      ))}
    </div>
  );
}

const STEPS = [
  { icon: FileSearch, title: "Read", body: "Circulars are collected from rbi.org.in and split into 9,000+ passages that keep their chapter and paragraph numbers." },
  { icon: Search, title: "Find", body: "Your question is matched by keywords and by meaning. The best six passages win, no more than three from one document." },
  { icon: Sparkles, title: "Answer", body: "A language model writes a short answer from those passages only, citing one for every sentence. Or you get direct quotes." },
  { icon: BadgeCheck, title: "Check", body: "Each sentence is compared with the passage it cites. Weak matches are flagged before you act on them." },
];

function Pipeline() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });
  return (
    <div ref={ref} className="relative mt-12">
      <div aria-hidden className="absolute top-7 right-[12%] left-[12%] hidden h-px bg-rule-strong lg:block">
        <motion.div className="h-full origin-left bg-gradient-brand" initial={{ scaleX: 0 }} animate={{ scaleX: inView ? 1 : 0 }} transition={{ duration: 1.6, ease: EASE }} />
        <div className="beam absolute inset-0 opacity-70" />
      </div>
      <ol className="grid gap-6 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <motion.li key={s.title} initial={{ opacity: 0, y: 20 }} animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6, ease: EASE, delay: 0.25 + i * 0.25 }} className="relative text-center">
            <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-rule bg-sheet text-accent shadow-sheet">
              <s.icon size={22} />
              <span className="num absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-gradient-brand text-[11px] font-bold text-white">{i + 1}</span>
            </span>
            <h3 className="mt-4 text-[17px] font-semibold text-ink">{s.title}</h3>
            <p className="mx-auto mt-1.5 max-w-[260px] text-[14px] leading-relaxed text-ink-2">{s.body}</p>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

/* A scripted, looping replay of a real question and the real passage that answers it. */
const DEMO_Q = "How many hours a day must a banking outlet provide services?";
const DEMO_A = [
  { t: "A banking outlet must provide services for at least four hours a day, on at least five days a week.", c: 1 },
  { t: "An outlet open for less than that is treated as a part-time banking outlet.", c: 1 },
  { t: "The working hours and days must be displayed prominently.", c: 1 },
];

function DemoWindow() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-120px" });
  const [phase, setPhase] = useState(0); // 0 typing, 1 searching, 2 answering, 3 verified
  const [typed, setTyped] = useState("");
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!inView) return;
    let alive = true;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      while (alive) {
        setPhase(0); setTyped(""); setShown(0);
        for (let i = 1; i <= DEMO_Q.length && alive; i++) { setTyped(DEMO_Q.slice(0, i)); await sleep(32); }
        await sleep(400); if (!alive) break;
        setPhase(1); await sleep(1100); if (!alive) break;
        setPhase(2);
        for (let i = 1; i <= DEMO_A.length && alive; i++) { setShown(i); await sleep(700); }
        setPhase(3); await sleep(4200);
      }
    })();
    return () => { alive = false; };
  }, [inView]);

  return (
    <div ref={ref} className="ring-gradient relative overflow-hidden rounded-[26px] border border-rule bg-sheet/80 shadow-glow backdrop-blur">
      <div className="flex items-center gap-2 border-b border-rule px-4 py-3">
        <span className="h-3 w-3 rounded-full bg-[#ff5f57]" /><span className="h-3 w-3 rounded-full bg-[#febc2e]" /><span className="h-3 w-3 rounded-full bg-[#28c840]" />
        <span className="mx-auto rounded-lg bg-sunk px-3 py-1 text-[12px] text-ink-3">regcopilot · live replay</span>
      </div>
      <div className="grid md:grid-cols-[1.05fr_1fr]">
        <div className="border-b border-rule p-6 md:border-r md:border-b-0">
          <div className="rounded-2xl border border-rule bg-paper px-4 py-3 text-[15.5px] text-ink">
            {typed}{phase === 0 && <span className="caret" />}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-[12px]">
            {["Searching 9,000+ passages", "Writing", "Checking citations"].map((s, i) => {
              const done = phase > i + 1 || (i === 2 && phase === 3);
              const active = phase === i + 1 && !(i === 2 && phase === 3);
              return (
                <span key={s} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors ${done ? "bg-ok-soft text-ok" : active ? "bg-accent-soft text-accent" : "bg-sunk text-ink-3"}`}>
                  {done ? <BadgeCheck size={13} /> : <span className={`h-1.5 w-1.5 rounded-full ${active ? "animate-pulse bg-accent" : "bg-ink-3/50"}`} />}
                  {s}
                </span>
              );
            })}
          </div>
          <div className="mt-5 min-h-[150px] space-y-2.5 text-[15px] leading-relaxed text-ink">
            {phase === 1 && [90, 76, 84].map((w, i) => <div key={i} className="shimmer h-3.5 rounded" style={{ width: `${w}%` }} />)}
            <AnimatePresence>
              {phase >= 2 && DEMO_A.slice(0, shown).map((s) => (
                <motion.p key={s.t} initial={{ opacity: 0, y: 6, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.45 }}>
                  {s.t}<span className="num mx-1 inline-grid h-5 min-w-5 place-items-center rounded-md bg-accent px-1 align-middle text-[11px] font-bold text-accent-ink">{s.c}</span>
                </motion.p>
              ))}
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {phase === 3 && (
              <motion.span initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-ok-soft px-2.5 py-1 text-[12.5px] font-semibold text-ok">
                <BadgeCheck size={14} /> All 3 cited sentences match their source
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className="bg-paper/60 p-6">
          <div className="flex items-center gap-2 text-[12.5px]">
            <span className="num grid h-6 min-w-6 place-items-center rounded-md bg-accent px-1.5 text-[11.5px] font-bold text-accent-ink">1</span>
            <RegBadge r="RBI" /><span className="text-ink-3">Master Direction · 28 Nov 2025</span>
          </div>
          <p className="mt-3 text-[15px] leading-snug font-semibold text-ink">Reserve Bank of India (Commercial Banks – Branch Authorisation) Directions, 2025</p>
          <p className="mt-1 text-[12.5px] text-ink-3">Chapter I – Preliminary › C. Definitions</p>
          <div className="mt-4 grid grid-cols-[2.25rem_1fr] gap-x-2 font-serif text-[15px] leading-[1.75] text-ink">
            <span className="pt-0.5 text-right font-sans text-[12px] text-ink-3">¶ 4</span>
            <p>
              (3) ‘Banking Outlet’ is a fixed point service delivery unit, manned by either bank’s staff or its Business Correspondent where services of
              acceptance of deposits, encashment of cheques / cash withdrawal, or lending of money are provided{" "}
              <mark key={`m${phase >= 2}`} className={`marked text-inherit ${phase >= 2 ? "draw" : ""}`} style={phase >= 2 ? undefined : { background: "none" }}>
                for a minimum of four hours per day for at least five days a week.
              </mark>{" "}
              … The working hours/days need to be displayed prominently.
            </p>
          </div>
          <Link to={`/?q=${encodeURIComponent(DEMO_Q)}`} className="mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-accent">
            <BookOpenText size={15} /> Ask it for real
          </Link>
        </div>
      </div>
    </div>
  );
}
