import { Moon, Search, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";

import { store } from "../lib/format";
import { CommandMenu } from "./CommandMenu";

const NAV = [
  { to: "/", label: "Ask" },
  { to: "/library", label: "Library" },
  { to: "/quality", label: "Quality" },
  { to: "/how-it-works", label: "How it works" },
];

function GitHubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden>
        <rect width="64" height="64" rx="14" fill="var(--accent)" />
        <path d="M18 16h20l8 8v24H18z" fill="var(--sheet)" />
        <rect x="22" y="30" width="20" height="6" rx="1.5" fill="#FFE45C" />
        <rect x="22" y="40" width="14" height="3" rx="1.5" fill="var(--accent)" />
        <rect x="22" y="25" width="16" height="3" rx="1.5" fill="var(--accent)" />
      </svg>
      <span className="text-[16px] font-bold tracking-[-0.01em] text-ink">RegCopilot</span>
    </span>
  );
}

export function Shell() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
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
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-sheet focus:px-3 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-rule bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-4 sm:px-6">
          <NavLink to="/" aria-label="RegCopilot home"><Logo /></NavLink>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"}
                className={({ isActive }) => `rounded-md px-3 py-1.5 text-[14px] font-medium transition-colors ${isActive ? "bg-sunk text-ink" : "text-ink-2 hover:text-ink"}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <button type="button" onClick={() => setMenu(true)}
              className="hidden items-center gap-2 rounded-lg border border-rule bg-sheet py-1.5 pr-1.5 pl-3 text-[13.5px] text-ink-3 hover:border-rule-strong sm:inline-flex">
              <Search size={15} /> Find a circular
              <kbd className="ml-4 rounded border border-rule bg-sunk px-1.5 font-sans text-[11.5px] text-ink-3">{mac ? "⌘" : "Ctrl"} K</kbd>
            </button>
            <button type="button" onClick={() => setMenu(true)} className="rounded-lg p-2 text-ink-2 hover:bg-sunk sm:hidden" aria-label="Find a circular"><Search size={18} /></button>
            <button type="button" onClick={() => setDark((d) => !d)} className="rounded-lg p-2 text-ink-2 hover:bg-sunk hover:text-ink"
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <a href="https://github.com/amannraj0/RegCopilot" target="_blank" rel="noreferrer" className="rounded-lg p-2 text-ink-2 hover:bg-sunk hover:text-ink" aria-label="Source code on GitHub">
              <GitHubMark />
            </a>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-rule px-3 py-1.5 md:hidden" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"}
              className={({ isActive }) => `shrink-0 rounded-md px-3 py-1 text-[13.5px] font-medium ${isActive ? "bg-sunk text-ink" : "text-ink-2"}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-4 py-6 text-[13px] text-ink-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>A research aid, not legal advice. Always confirm against the original circular. Not affiliated with RBI or SEBI.</p>
          <p>Built by <a className="font-medium text-ink-2 hover:text-ink" href="https://github.com/amannraj0">Aman Raj</a> · MIT licence</p>
        </div>
      </footer>
      <CommandMenu open={menu} onOpenChange={setMenu} dark={dark} setDark={setDark} />
    </div>
  );
}
