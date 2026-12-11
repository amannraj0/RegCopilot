// Renders the model's answer: paragraphs, bullet lists, **bold**, and [n] citation chips.
import { Fragment, type ReactNode } from "react";

export function CiteChip({ n, active, onSelect }: { n: number; active: boolean; onSelect: (n: number) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(n)}
      onMouseEnter={() => onSelect(n)}
      onFocus={() => onSelect(n)}
      aria-label={`Show source ${n}`}
      className={`num mx-0.5 inline-flex h-[1.35em] min-w-[1.35em] -translate-y-px items-center justify-center rounded-[5px] px-1 align-middle text-[0.72em] font-bold transition-colors ${
        active ? "bg-accent text-accent-ink" : "bg-accent-soft text-accent hover:bg-accent hover:text-accent-ink"
      }`}
    >
      {n}
    </button>
  );
}

function inline(text: string, active: number | null, onSelect: (n: number) => void, max: number): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\[\d{1,2}\](?:\s*\[\d{1,2}\])*|_\([^)]*\)_)/g;
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) out.push(<strong key={key++} className="font-semibold text-ink">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("_(")) out.push(<em key={key++} className="text-ink-3">{tok.slice(1, -1)}</em>);
    else
      for (const c of tok.matchAll(/\d{1,2}/g)) {
        const n = Number(c[0]);
        out.push(n >= 1 && n <= max ? <CiteChip key={key++} n={n} active={active === n} onSelect={onSelect} /> : `[${n}]`);
      }
    last = m.index! + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function AnswerText({ text, active, onSelect, sources, streaming }: {
  text: string; active: number | null; onSelect: (n: number) => void; sources: number; streaming: boolean;
}) {
  const blocks: { type: "p" | "ul"; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      blocks.push({ type: "p", lines: [] });
      continue;
    }
    const bullet = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];
    if (bullet) {
      if (last?.type === "ul") last.lines.push(bullet[1]);
      else blocks.push({ type: "ul", lines: [bullet[1]] });
    } else if (last?.type === "p" && last.lines.length) last.lines.push(line);
    else blocks.push({ type: "p", lines: [line] });
  }
  const visible = blocks.filter((b) => b.lines.length);
  if (!visible.length && streaming) return <span className="caret" />;
  return (
    <div className="space-y-3 text-[16.5px] leading-[1.65] text-ink">
      {visible.map((b, i) =>
        b.type === "ul" ? (
          <ul key={i} className="space-y-2 pl-1">
            {b.lines.map((l, j) => (
              <li key={j} className="relative pl-5 before:absolute before:top-[0.72em] before:left-0.5 before:h-1.5 before:w-1.5 before:rounded-full before:bg-ink-3">
                {inline(l, active, onSelect, sources)}
                {streaming && i === visible.length - 1 && j === b.lines.length - 1 && <span className="caret" />}
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            {b.lines.map((l, j) => (
              <Fragment key={j}>{j > 0 && " "}{inline(l, active, onSelect, sources)}</Fragment>
            ))}
            {streaming && i === visible.length - 1 && <span className="caret" />}
          </p>
        ),
      )}
    </div>
  );
}
