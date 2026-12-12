import { motion } from "motion/react";
import { ArrowUp, Quote, Sparkles, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { type Filters, sourceNames, useStats } from "../lib/api";
import { EXAMPLES } from "../lib/examples";
import { ActiveFilters, FilterButton } from "./Filters";
import { useTypewriter } from "./motion";

export function AskBox({ value, onChange, onSubmit, busy, onStop, filters, setFilters, generate, setGenerate, onlyTitle, large }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; busy: boolean; onStop: () => void;
  filters: Filters; setFilters: (f: Filters) => void; generate: boolean; setGenerate: (g: boolean) => void; onlyTitle: string; large: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);
  const stats = useStats();
  const names = sourceNames(stats);
  const canWrite = stats?.generation !== false;
  const typed = useTypewriter(EXAMPLES, large && !value && !focused);
  const placeholder = large && !focused && !value ? typed : `Ask about any ${names} circular or direction…`;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (e.key === "/" && tag !== "TEXTAREA" && tag !== "INPUT") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="relative">
      {large && (
        <motion.div aria-hidden className="absolute -inset-px rounded-[22px] bg-gradient-brand blur-md"
          animate={{ opacity: focused ? 0.55 : 0.22 }} transition={{ duration: 0.4 }} />
      )}
      <div className={`relative rounded-[21px] border bg-sheet transition-colors ${large ? "border-transparent shadow-glow" : "border-rule-strong shadow-sheet focus-within:border-accent"}`}>
        <label htmlFor="question" className="sr-only">Your question</label>
        <textarea id="question" ref={ref} rows={1} value={value} onChange={(e) => onChange(e.target.value)} maxLength={500}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSubmit(); } }}
          placeholder={placeholder}
          className={`block w-full resize-none bg-transparent px-5 pt-4 text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none ${large ? "min-h-[92px] text-[18.5px] leading-relaxed" : "text-[16px] leading-normal"}`} />
        <div className="flex flex-wrap items-center gap-2 px-3 pt-1 pb-3">
          <FilterButton value={filters} onChange={setFilters} />
          {canWrite ? (
            <div className="relative inline-flex rounded-xl bg-sunk p-0.5 text-[13px] font-medium" role="radiogroup" aria-label="Answer style">
              {[{ on: true, label: "Written answer", Icon: Sparkles }, { on: false, label: "Quotes only", Icon: Quote }].map(({ on, label, Icon }) => (
                <button key={label} type="button" role="radio" aria-checked={generate === on} onClick={() => setGenerate(on)}
                  className={`relative inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 transition-colors ${generate === on ? "text-ink" : "text-ink-3 hover:text-ink"}`}>
                  {generate === on && <motion.span layoutId="answer-style" className="absolute inset-0 rounded-[10px] bg-sheet shadow-sm" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                  <Icon size={14} className="relative" /> <span className="relative">{label}</span>
                </button>
              ))}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-1 text-[13px] text-ink-3"><Quote size={14} /> Answers quote the circulars word for word</span>
          )}
          <div className="ml-auto flex items-center gap-3">
          {large && <span className="hidden text-[12px] text-ink-3 lg:inline">Enter to ask · Shift+Enter for a new line</span>}
          {busy ? (
            <button type="button" onClick={onStop} className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-paper" aria-label="Stop"><Square size={13} fill="currentColor" /></button>
          ) : (
            <motion.button type="submit" disabled={value.trim().length < 3} aria-label="Ask" whileTap={{ scale: 0.92 }}
              className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-brand text-white shadow-glow transition-opacity disabled:opacity-35 disabled:shadow-none">
              <ArrowUp size={18} strokeWidth={2.5} />
            </motion.button>
          )}
          </div>
        </div>
        <div className="px-4 pb-3 empty:hidden"><ActiveFilters value={filters} onChange={setFilters} docTitle={onlyTitle} /></div>
      </div>
    </form>
  );
}
