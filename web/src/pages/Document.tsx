import { ArrowLeft, ArrowUpRight, FileDown, MessageSquareText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router";

import { RegBadge } from "../components/Badges";
import { type DocFull, api } from "../lib/api";
import { KIND_LABEL, REG_NAME, fmtDate, fmtInt } from "../lib/format";

export default function DocumentPage() {
  const { id = "" } = useParams();
  const loc = useLocation();
  const [doc, setDoc] = useState<DocFull | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const ac = new AbortController();
    setDoc(null);
    setError("");
    api.document(id, ac.signal).then(setDoc).catch((e) => !ac.signal.aborted && setError(e.message));
    return () => ac.abort();
  }, [id]);

  useEffect(() => {
    if (!doc || !loc.hash) return;
    const el = document.getElementById(loc.hash.slice(1));
    if (el) {
      el.scrollIntoView({ block: "center" });
      el.classList.add("ring-2", "ring-accent");
      setTimeout(() => el.classList.remove("ring-2", "ring-accent"), 2200);
    }
  }, [doc, loc.hash]);

  // Table of contents: the first chunk of every distinct heading path.
  const toc = useMemo(() => {
    const seen = new Set<string>();
    return (doc?.chunks ?? []).filter((c) => c.path && !seen.has(c.path) && seen.add(c.path));
  }, [doc]);

  if (error) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-20 text-center">
        <p className="text-[18px] font-semibold text-ink">This document isn’t in the library.</p>
        <p className="mt-1 text-ink-2">It may have been removed in the last refresh.</p>
        <Link to="/library" className="mt-4 inline-block font-semibold text-accent">Back to the library</Link>
      </div>
    );
  }
  if (!doc) return <div className="mx-auto max-w-[1100px] px-6 py-16"><div className="h-8 w-2/3 animate-pulse rounded bg-sunk" /></div>;

  const host = doc.regulator === "RBI" ? "rbi.org.in" : "sebi.gov.in";
  let lastPath = "";
  return (
    <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_280px]">
      <article className="min-w-0">
        <Link to="/library" className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-2 hover:text-ink"><ArrowLeft size={15} /> Library</Link>
        <div className="mt-5 flex flex-wrap items-center gap-2 text-[13.5px]">
          <RegBadge r={doc.regulator} size="md" />
          <span className="text-ink-2">{KIND_LABEL[doc.kind]}</span>
          <span className="text-ink-3" aria-hidden>·</span>
          <time className="num text-ink-2" dateTime={doc.date}>{fmtDate(doc.date, true)}</time>
        </div>
        <h1 className="mt-3 max-w-[46rem] font-display text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-balance text-ink sm:text-[40px]">{doc.title}</h1>
        {(doc.number || doc.ref) && (
          <p className="num mt-3 text-[13.5px] break-all text-ink-3">{[doc.number, doc.ref].filter(Boolean).join("  ·  ")}</p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to={`/?doc=${doc.id}`} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2.5 text-[14px] font-semibold text-white shadow-glow">
            <MessageSquareText size={16} /> Ask about this document
          </Link>
          <a href={doc.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-rule-strong bg-sheet px-3.5 py-2 text-[14px] font-semibold text-ink hover:border-ink-3">
            Original on {host} <ArrowUpRight size={15} />
          </a>
          {doc.pdf_url && (
            <a href={doc.pdf_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[14px] font-medium text-ink-2 hover:bg-sunk">
              <FileDown size={15} /> PDF
            </a>
          )}
        </div>
        <div className="mt-10 max-w-[44rem] font-serif text-[17.5px] leading-[1.75] text-ink">
          {doc.chunks.map((c, idx) => {
            const heading = c.path && c.path !== lastPath ? c.path : "";
            const first = idx === 0;
            lastPath = c.path;
            return (
              <section key={c.chunk} id={`c${c.chunk}`} className="scroll-mt-24 rounded-lg transition-shadow">
                {heading && <h2 className={`${first ? "" : "mt-10"} mb-3 font-sans text-[16px] leading-snug font-semibold text-ink`}>{heading.split(" › ").slice(-1)[0]}</h2>}
                <div className="grid grid-cols-[2.75rem_1fr] gap-x-3 py-1.5">
                  <span className="num pt-1 text-right font-sans text-[12.5px] text-ink-3 select-none">{c.para ? `¶ ${c.para}` : ""}</span>
                  <p className="whitespace-pre-line">{c.text}</p>
                </div>
              </section>
            );
          })}
        </div>
      </article>
      <aside className="space-y-8 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto scroll-thin">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-3xl border border-rule bg-sheet p-5 text-[13.5px]">
          <dt className="text-ink-3">Issued by</dt><dd className="text-ink">{REG_NAME[doc.regulator]}</dd>
          {doc.department && <><dt className="text-ink-3">Department</dt><dd className="text-ink">{doc.department}</dd></>}
          <dt className="text-ink-3">Length</dt><dd className="num text-ink">{fmtInt(doc.words)} words</dd>
          <dt className="text-ink-3">Passages</dt><dd className="num text-ink">{doc.chunks.length}</dd>
        </dl>
        {(doc.amended_by.length > 0 || doc.refers_to.length > 0) && (
          <div>
            {doc.amended_by.length > 0 && <Related title="Referred to by later documents" items={doc.amended_by} />}
            {doc.refers_to.length > 0 && <Related title="Refers to" items={doc.refers_to} />}
          </div>
        )}
        {toc.length > 1 && (
          <nav aria-label="Contents">
            <h2 className="mb-2 text-[13.5px] font-semibold text-ink">Contents</h2>
            <ul className="space-y-0.5 border-l border-rule">
              {toc.map((c) => (
                <li key={c.chunk}>
                  <a href={`#c${c.chunk}`} className="-ml-px block border-l border-transparent py-1 pl-3 text-[13px] leading-snug text-ink-2 hover:border-ink-3 hover:text-ink">
                    {c.path.split(" › ").slice(-1)[0]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </aside>
    </div>
  );
}

function Related({ title, items }: { title: string; items: { id: string; title: string; date: string }[] }) {
  return (
    <div className="mb-6">
      <h2 className="mb-2 text-[13.5px] font-semibold text-ink">{title}</h2>
      <ul className="space-y-1">
        {items.map((r) => (
          <li key={r.id}>
            <Link to={`/library/${r.id}`} className="block rounded-lg p-2 -mx-2 hover:bg-sunk">
              <span className="line-clamp-2 text-[13.5px] leading-snug text-ink">{r.title}</span>
              <time className="num text-[12px] text-ink-3">{fmtDate(r.date)}</time>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
