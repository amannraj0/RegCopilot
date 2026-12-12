import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";

import type { Source } from "../lib/api";
import { KIND_LABEL, fmtDate } from "../lib/format";
import { segmentsFor } from "../lib/highlight";
import { RegBadge } from "./Badges";

export function SourcePane({ sources, active, setActive, answer }: {
  sources: Source[]; active: number; setActive: (n: number) => void; answer: string;
}) {
  const s = sources.find((x) => x.n === active) ?? sources[0];
  const segments = useMemo(() => (s ? segmentsFor(s.text, s.n, answer) : []), [s, answer]);
  if (!s) return null;
  const host = s.regulator === "RBI" ? "rbi.org.in" : "sebi.gov.in";
  const hasMark = segments.some((g) => g.marked);
  return (
    <article className="flex h-full flex-col" aria-label={`Source ${s.n}`}>
      <header className="border-b border-rule px-6 pt-5 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13px]">
            <span className="num grid h-6 min-w-6 place-items-center rounded-md bg-gradient-brand px-1.5 text-[12px] font-bold text-white">{s.n}</span>
            <RegBadge r={s.regulator} />
            <span className="text-ink-3">{KIND_LABEL[s.kind]}</span>
            <span className="text-ink-3" aria-hidden>·</span>
            <time className="num text-ink-2" dateTime={s.date}>{fmtDate(s.date)}</time>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" className="rounded-md p-1.5 text-ink-2 hover:bg-sunk disabled:opacity-30" disabled={active <= 1}
              onClick={() => setActive(active - 1)} aria-label="Previous source"><ChevronLeft size={16} /></button>
            <span className="num w-10 text-center text-[12.5px] text-ink-3">{s.n} / {sources.length}</span>
            <button type="button" className="rounded-md p-1.5 text-ink-2 hover:bg-sunk disabled:opacity-30" disabled={active >= sources.length}
              onClick={() => setActive(active + 1)} aria-label="Next source"><ChevronRight size={16} /></button>
          </div>
        </div>
        <h2 className="mt-3 font-display text-[19px] leading-snug font-bold tracking-[-0.015em] text-balance text-ink">{s.title}</h2>
        {s.number && <p className="num mt-1 text-[12.5px] break-all text-ink-3">{s.number}</p>}
      </header>
      <div className="scroll-thin flex-1 overflow-y-auto px-6 py-5">
        {s.path && <p className="mb-3 text-[13px] font-medium text-ink-2">{s.path}</p>}
        <div className="grid grid-cols-[3rem_1fr] gap-x-2">
          <div className="num pt-1 text-right text-[13px] text-ink-3 select-none" aria-label={s.para ? `Paragraph ${s.para}` : undefined}>
            {s.para ? `¶ ${s.para}` : ""}
          </div>
          <div className="prose-source font-serif text-[17px] leading-[1.72] whitespace-pre-line text-ink" key={`${s.n}-${answer.length > 0}`}>
            {segments.map((g, i) => (g.marked ? <mark key={i} className="marked draw text-inherit">{g.text}</mark> : <span key={i}>{g.text}</span>))}
          </div>
        </div>
        {!hasMark && answer && (
          <p className="mt-5 text-[13px] text-ink-3">Retrieved as context. The answer does not quote this passage directly.</p>
        )}
      </div>
      <footer className="flex flex-wrap items-center gap-2 border-t border-rule px-6 py-3 text-[13.5px]">
        <Link to={`/library/${s.doc_id}#c${s.chunk}`} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-ink hover:bg-sunk">
          <BookOpen size={15} /> Read in full
        </Link>
        <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-ink-2 hover:bg-sunk">
          Original on {host} <ArrowUpRight size={15} />
        </a>
      </footer>
    </article>
  );
}
