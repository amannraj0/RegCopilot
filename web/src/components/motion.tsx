// Small animation primitives built on Motion. All of them respect prefers-reduced-motion through the
// <MotionConfig reducedMotion="user"> at the app root.
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform, type Variants } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

export const EASE = [0.22, 1, 0.36, 1] as const;

/** Fade and rise into view once, when scrolled to. */
export function Reveal({ children, delay = 0, y = 18, className }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.7, ease: EASE, delay }}>
      {children}
    </motion.div>
  );
}

export const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
export const rise: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};

/** A number that counts up from 0 the first time it scrolls into view. */
export function CountUp({ to, format = (n) => Math.round(n).toLocaleString("en-IN"), duration = 1.4 }: {
  to: number; format?: (n: number) => string; duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const v = useMotionValue(0);
  const text = useTransform(v, format);
  useEffect(() => {
    if (!inView) return;
    if (reduce) { v.set(to); return; }
    const c = animate(v, to, { duration, ease: EASE });
    return () => c.stop();
  }, [inView, to, reduce, v, duration]);
  return <motion.span ref={ref} className="num">{text}</motion.span>;
}

/** Cycles through phrases with a typing effect; used as the ask box placeholder. */
export function useTypewriter(phrases: string[], active: boolean) {
  const [text, setText] = useState("");
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!active || !phrases.length) return;
    if (reduce) { setText(phrases[0]); return; }
    let i = 0, j = 0, deleting = false, t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const p = phrases[i % phrases.length];
      if (!deleting) {
        j++;
        setText(p.slice(0, j));
        if (j === p.length) { deleting = true; t = setTimeout(tick, 2200); return; }
        t = setTimeout(tick, 28 + Math.random() * 30);
      } else {
        j -= 3;
        setText(p.slice(0, Math.max(0, j)));
        if (j <= 0) { deleting = false; i++; t = setTimeout(tick, 350); return; }
        t = setTimeout(tick, 14);
      }
    };
    t = setTimeout(tick, 600);
    return () => clearTimeout(t);
  }, [phrases, active, reduce]);
  return text;
}

/** Card that tilts its spotlight towards the pointer. */
export function Spotlight({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    ref.current!.style.setProperty("--x", `${e.clientX - r.left}px`);
    ref.current!.style.setProperty("--y", `${e.clientY - r.top}px`);
  };
  return (
    <div ref={ref} onPointerMove={onMove}
      className={`group relative overflow-hidden ${className}`}>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: "radial-gradient(420px circle at var(--x) var(--y), color-mix(in oklab, var(--accent) 14%, transparent), transparent 60%)" }} />
      {children}
    </div>
  );
}
