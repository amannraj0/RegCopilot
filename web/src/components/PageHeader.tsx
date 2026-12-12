import { motion } from "motion/react";
import type { ReactNode } from "react";

import { EASE } from "./motion";

/** Shared page intro: soft aurora band, display headline, one-line lead. */
export function PageHeader({ eyebrow, title, lead, children }: { eyebrow?: ReactNode; title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="relative isolate overflow-hidden">
      <div className="aurora !h-[460px] opacity-70" aria-hidden><span /><span /><span /></div>
      <div className="mx-auto max-w-[1180px] px-5 pt-14 pb-8">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
          {eyebrow && <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-rule bg-sheet/70 px-3 py-1 text-[12.5px] font-medium text-ink-2 backdrop-blur">{eyebrow}</div>}
          <h1 className="font-display text-[38px] leading-[1.05] font-bold tracking-[-0.035em] text-ink sm:text-[52px]">{title}</h1>
          {lead && <p className="mt-4 max-w-[680px] text-[16.5px] leading-relaxed text-ink-2">{lead}</p>}
          {children}
        </motion.div>
      </div>
    </div>
  );
}
