import { Search } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { RegBadge } from "../components/Badges";
import { rise, stagger } from "../components/motion";
import { PageHeader } from "../components/PageHeader";
import { type DocMeta, type Kind, type Regulator, api } from "../lib/api";
import { KIND_LABEL, fmtDate, fmtInt } from "../lib/format";

const PAGE = 60;
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function Library() {
  const [params, setParams] = useSearchParams();
  const regulator = (params.get("regulator") ?? "") as Regulator | "";
  const kind = (params.get("kind") ?? "") as Kind | "";
  const [q, setQ] = useState(params.get("q") ?? "");
  const [items, setItems] = useState<DocMeta[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      api.documents({ regulator, kind, q, limit }, ac.signal)
        .then((r) => { setItems(r.items); setTotal(r.total); setLoading(false); })
        .catch(() => {});
    }, q ? 150 : 0);
    return () => { clearTimeout(t); ac.abort(); };
  }, [regulator, kind, q, limit]);

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    setParams(p, { replace: true });
    setLimit(PAGE);
  };

  const groups = useMemo(() => {
    const g: { key: string; label: string; docs: DocMeta[] }[] = [];
    for (const d of items) {
      const key = d.date ? d.date.slice(0, 7) : "undated";
      const label = d.date ? `${MONTH[Number(d.date.slice(5, 7)) - 1]} ${d.date.slice(0, 4)}` : "Undated";
      if (g.at(-1)?.key !== key) g.push({ key, label, docs: [] });
      g.at(-1)!.docs.push(d);
    }
    return g;
  }, [items]);

  const seg = (value: string, current: string, label: string, key: string) => (
    <button type="button" key={value} onClick={() => set(key, value)} aria-pressed={current === value}
      className={`rounded-md px-3 py-1 text-[13.5px] font-medium ${current === value ? "bg-sheet text-ink shadow-sm" : "text-ink-3 hover:text-ink"}`}>{label}</button>
  );

  return (
    <div>
      <PageHeader title="The library" lead={<>Every document the assistant can cite, newest first. A robot re-reads the regulator’s website every Monday and adds anything new.</>} />
    <div className="mx-auto max-w-[1180px] px-5 pb-10">
      <div className="glass sticky top-[5.25rem] z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-rule px-4 py-3 shadow-sheet">
        <label className="relative min-w-[240px] flex-1">
          <span className="sr-only">Filter by title, number or department</span>
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => { setQ(e.target.value); set("q", e.target.value); }} placeholder="Title, circular number or department"
            className="w-full rounded-xl border border-rule-strong bg-sheet py-2 pr-3 pl-9 text-[14.5px] text-ink outline-none placeholder:text-ink-3 focus:border-accent" />
        </label>
        <div className="inline-flex rounded-lg bg-sunk p-0.5" role="group" aria-label="Regulator">
          {seg("", regulator, "All", "regulator")}{seg("RBI", regulator, "RBI", "regulator")}{seg("SEBI", regulator, "SEBI", "regulator")}
        </div>
        <select value={kind} onChange={(e) => set("kind", e.target.value)} aria-label="Document type"
          className="rounded-lg border border-rule-strong bg-sheet px-2.5 py-1.5 text-[13.5px] text-ink">
          <option value="">All types</option>
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <span className="num text-[13px] text-ink-3" aria-live="polite">{loading ? "Loading…" : `${fmtInt(total)} documents`}</span>
      </div>
      {!loading && !items.length && (
        <div className="mt-10 rounded-xl border border-dashed border-rule-strong p-10 text-center">
          <p className="font-semibold text-ink">No documents match.</p>
          <p className="mt-1 text-[14px] text-ink-2">Try a shorter search, or clear the regulator and type filters.</p>
        </div>
      )}
      <div className="mt-4 space-y-8">
        {groups.map((g) => (
          <section key={g.key} aria-labelledby={`m-${g.key}`}>
            <h2 id={`m-${g.key}`} className="mb-2 font-display text-[15px] font-bold text-ink">{g.label}</h2>
            <motion.ul variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-40px" }} className="divide-y divide-rule overflow-hidden rounded-2xl border border-rule bg-sheet">
              {g.docs.map((d) => (
                <motion.li key={d.id} variants={rise}>
                  <Link to={`/library/${d.id}`} className="grid gap-x-4 gap-y-1 px-5 py-3.5 transition-colors hover:bg-sunk sm:grid-cols-[5.5rem_1fr_auto]">
                    <time className="num pt-0.5 text-[13px] text-ink-3">{fmtDate(d.date)}</time>
                    <span className="min-w-0">
                      <span className="block text-[14.5px] leading-snug font-medium text-ink">{d.title}</span>
                      <span className="mt-0.5 block truncate text-[12.5px] text-ink-3">
                        {KIND_LABEL[d.kind]}{d.department ? ` · ${d.department}` : ""}{d.number ? ` · ${d.number}` : ""}
                      </span>
                    </span>
                    <span className="hidden sm:block"><RegBadge r={d.regulator} /></span>
                  </Link>
                </motion.li>
              ))}
            </motion.ul>
          </section>
        ))}
      </div>
      {items.length < total && (
        <div className="mt-8 text-center">
          <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="rounded-xl border border-rule-strong bg-sheet px-4 py-2 text-[14px] font-semibold text-ink hover:border-ink-3">
            Show more ({fmtInt(total - items.length)} left)
          </button>
        </div>
      )}
    </div>
    </div>
  );
}
