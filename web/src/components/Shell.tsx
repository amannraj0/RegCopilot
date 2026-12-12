import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Moon, Search, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, useLocation, useOutlet } from "react-router";

import { store } from "../lib/format";
import { CommandMenu } from "./CommandMenu";
import { EASE } from "./motion";

const NAV = [
  { to: "/", label: "Ask" },
  { to: "/library", label: "Library" },
  { to: "/quality", label: "Quality" },
  { to: "/how-it-works", label: "How it works" },
];

function GitHubMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative grid h-8 w-8 place-items-center overflow-hidden rounded-[10px] bg-gradient-brand shadow-glow">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
          <path d="M6 3h8l4 4v14H6z" fill="white" opacity="0.95" />
          <rect x="8" y="11" width="8" height="2.6" rx="1" fill="#FFE45C" />
          <rect x="8" y="15.5" width="5.5" height="1.6" rx="0.8" fill="#3a55f5" />
          <rect x="8" y="7.5" width="6" height="1.6" rx="0.8" fill="#3a55f5" />
        </svg>
      </span>
      <span className="font-display text-[17px] font-bold tracking-[-0.02em] text-ink">RegCopilot</span>
    </span>
  );
}

export function Shell() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  const outlet = useOutlet();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    store.set("rc-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenu((m) => !m);
      }
    };
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const section = "/" + (loc.pathname.split("/")[1] ?? "");

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-sheet focus:px-3 focus:py-2">Skip to content</a>
        <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5">
          <motion.div initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: EASE }}
            className={`glass mx-auto flex h-14 max-w-[1320px] items-center gap-4 rounded-2xl border px-3 transition-[border-color,box-shadow] duration-300 sm:px-4 ${
              scrolled ? "border-rule shadow-sheet" : "border-transparent"}`}>
            <NavLink to="/" aria-label="RegCopilot home"><Logo /></NavLink>
            <nav className="ml-2 hidden items-center md:flex" aria-label="Main">
              {NAV.map((n) => {
                const active = n.to === section || (n.to === "/" && section === "/");
                return (
                  <NavLink key={n.to} to={n.to} className={`relative rounded-lg px-3.5 py-1.5 text-[14px] font-medium transition-colors ${active ? "text-ink" : "text-ink-3 hover:text-ink"}`}>
                    {active && (
                      <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-lg bg-sunk ring-1 ring-rule"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }} />
                    )}
                    <span className="relative">{n.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="ml-auto flex items-center gap-1.5">
              <button type="button" onClick={() => setMenu(true)}
                className="hidden items-center gap-2 rounded-xl border border-rule bg-sheet/70 py-1.5 pr-1.5 pl-3 text-[13.5px] text-ink-3 transition-colors hover:border-rule-strong hover:text-ink sm:inline-flex">
                <Search size={15} /> Find a circular
                <kbd className="ml-5 rounded-md border border-rule bg-sunk px-1.5 font-sans text-[11.5px] text-ink-3">{mac ? "⌘" : "Ctrl"} K</kbd>
              </button>
              <button type="button" onClick={() => setMenu(true)} className="rounded-xl p-2 text-ink-2 hover:bg-sunk sm:hidden" aria-label="Find a circular"><Search size={18} /></button>
              <button type="button" onClick={() => setDark((d) => !d)} className="relative grid h-9 w-9 place-items-center rounded-xl text-ink-2 hover:bg-sunk hover:text-ink"
                aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={dark ? "sun" : "moon"} initial={{ rotate: -90, scale: 0.5, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }}
                    exit={{ rotate: 90, scale: 0.5, opacity: 0 }} transition={{ duration: 0.25 }}>
                    {dark ? <Sun size={18} /> : <Moon size={18} />}
                  </motion.span>
                </AnimatePresence>
              </button>
              <a href="https://github.com/amannraj0/RegCopilot" target="_blank" rel="noreferrer"
                className="hidden items-center gap-2 rounded-xl bg-ink px-3 py-2 text-[13px] font-semibold text-paper transition-transform hover:-translate-y-px sm:inline-flex">
                <GitHubMark /> GitHub
              </a>
            </div>
          </motion.div>
          <nav className="glass mx-auto mt-2 flex max-w-[1320px] gap-1 overflow-x-auto rounded-xl border border-rule p-1 md:hidden" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"}
                className={({ isActive }) => `shrink-0 rounded-lg px-3 py-1 text-[13.5px] font-medium ${isActive ? "bg-sunk text-ink" : "text-ink-3"}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        </header>
        <main id="main" className="flex-1">
          <AnimatePresence mode="wait">
            <motion.div key={section} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.35, ease: EASE }}>
              {outlet}
            </motion.div>
          </AnimatePresence>
        </main>
        <footer className="mt-16 border-t border-rule">
          <div className="mx-auto flex max-w-[1320px] flex-col gap-3 px-5 py-8 text-[13px] text-ink-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Logo />
              <span className="hidden sm:inline">A research aid, not legal advice. Not affiliated with RBI or SEBI.</span>
            </div>
            <p>Built by <a className="font-medium text-ink-2 hover:text-ink" href="https://github.com/amannraj0">Aman Raj</a> · Open source, MIT</p>
          </div>
        </footer>
        <CommandMenu open={menu} onOpenChange={setMenu} dark={dark} setDark={setDark} />
      </div>
    </MotionConfig>
  );
}
