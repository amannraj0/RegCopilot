import * as Popover from "@radix-ui/react-popover";
import { Check, SlidersHorizontal, X } from "lucide-react";

import { type Filters, type Kind, type Regulator, regulatorsIn, useStats } from "../lib/api";
import { KIND_LABEL } from "../lib/format";

const RANGES = [
  { id: "any", label: "Any date", months: 0 },
  { id: "3m", label: "Last 3 months", months: 3 },
  { id: "6m", label: "Last 6 months", months: 6 },
  { id: "12m", label: "Last 12 months", months: 12 },
] as const;

function monthsAgo(m: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - m);
  return d.toISOString().slice(0, 10);
}

export function countFilters(f: Filters): number {
  return (f.regulators?.length ? 1 : 0) + (f.kinds?.length ? 1 : 0) + (f.date_from ? 1 : 0) + (f.doc_ids?.length ? 1 : 0);
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13.5px] font-medium transition-colors ${
        on ? "border-accent bg-accent-soft text-accent" : "border-rule text-ink-2 hover:border-rule-strong hover:text-ink"}`}>
      {on && <Check size={14} strokeWidth={2.5} />}
      {children}
    </button>
  );
}

export function FilterButton({ value, onChange }: { value: Filters; onChange: (f: Filters) => void }) {
  const n = countFilters(value);
  const regs = regulatorsIn(useStats());
  const toggle = <T extends string>(list: T[] | undefined, x: T) => (list?.includes(x) ? list.filter((y) => y !== x) : [...(list ?? []), x]);
  const range = RANGES.find((r) => r.months && value.date_from === monthsAgo(r.months))?.id ?? (value.date_from ? "custom" : "any");
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px] font-medium text-ink-2 hover:bg-sunk hover:text-ink">
          <SlidersHorizontal size={15} />
          Filters
          {n > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-ink">{n}</span>}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8}
          className="z-50 w-[min(92vw,380px)] rounded-xl border border-rule bg-sheet p-4 shadow-sheet">
          {regs.length > 1 && <fieldset className="mb-4">
            <legend className="mb-2 text-[13px] font-semibold text-ink">Regulator</legend>
            <div className="flex flex-wrap gap-2">
              {regs.map((r) => (
                <Toggle key={r} on={!!value.regulators?.includes(r)} onClick={() => onChange({ ...value, regulators: toggle(value.regulators, r) })}>{r}</Toggle>
              ))}
            </div>
          </fieldset>}
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-ink">Document type</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
                <Toggle key={k} on={!!value.kinds?.includes(k)} onClick={() => onChange({ ...value, kinds: toggle(value.kinds, k) })}>{KIND_LABEL[k]}</Toggle>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-4">
            <legend className="mb-2 text-[13px] font-semibold text-ink">Issued</legend>
            <div className="flex flex-wrap gap-2">
              {RANGES.map((r) => (
                <Toggle key={r.id} on={range === r.id} onClick={() => onChange({ ...value, date_from: r.months ? monthsAgo(r.months) : "" })}>{r.label}</Toggle>
              ))}
            </div>
          </fieldset>
          <div className="mt-5 flex items-center justify-between border-t border-rule pt-3">
            <button type="button" className="text-[13.5px] font-medium text-ink-2 hover:text-ink disabled:opacity-40" disabled={!n}
              onClick={() => onChange({})}>Clear all</button>
            <Popover.Close className="rounded-lg bg-ink px-3 py-1.5 text-[13.5px] font-semibold text-paper">Done</Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function ActiveFilters({ value, onChange, docTitle }: { value: Filters; onChange: (f: Filters) => void; docTitle?: string }) {
  const chips: { label: string; clear: () => void }[] = [];
  if (value.regulators?.length) chips.push({ label: value.regulators.join(" + "), clear: () => onChange({ ...value, regulators: [] }) });
  if (value.kinds?.length) chips.push({ label: value.kinds.map((k) => KIND_LABEL[k]).join(", "), clear: () => onChange({ ...value, kinds: [] }) });
  if (value.date_from) chips.push({ label: `Since ${value.date_from}`, clear: () => onChange({ ...value, date_from: "" }) });
  if (value.doc_ids?.length) chips.push({ label: docTitle ? `Only: ${docTitle.slice(0, 48)}${docTitle.length > 48 ? "…" : ""}` : "One document", clear: () => onChange({ ...value, doc_ids: [] }) });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((c) => (
        <span key={c.label} className="inline-flex items-center gap-1 rounded-md bg-sunk py-0.5 pr-1 pl-2 text-[12.5px] font-medium text-ink-2">
          {c.label}
          <button type="button" onClick={c.clear} className="rounded p-0.5 hover:bg-rule" aria-label={`Remove filter ${c.label}`}><X size={12} /></button>
        </span>
      ))}
    </div>
  );
}
