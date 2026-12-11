import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { BookOpen, FileText, Gauge, MessageSquareText, Moon, Workflow } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { api, type DocMeta } from "../lib/api";
import { fmtDate } from "../lib/format";
import { RegBadge } from "./Badges";

export function CommandMenu({ open, onOpenChange, dark, setDark }: {
  open: boolean; onOpenChange: (o: boolean) => void; dark: boolean; setDark: (d: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const nav = useNavigate();
  useEffect(() => {
    if (!open) return;
    const ac = new AbortController();
    const t = setTimeout(() => api.documents({ q, limit: 12 }, ac.signal).then((r) => setDocs(r.items)).catch(() => {}), q ? 120 : 0);
    return () => { clearTimeout(t); ac.abort(); };
  }, [q, open]);
  const go = (to: string) => { onOpenChange(false); setQ(""); nav(to); };
  const item = "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-[14px] text-ink-2 data-[selected=true]:bg-sunk data-[selected=true]:text-ink";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-[12vh] left-1/2 z-50 w-[min(94vw,620px)] -translate-x-1/2 overflow-hidden rounded-2xl border border-rule bg-sheet shadow-sheet">
          <Dialog.Title className="sr-only">Find a circular or page</Dialog.Title>
          <Command shouldFilter={false} label="Command menu">
            <Command.Input value={q} onValueChange={setQ} placeholder="Circular title, number or department…"
              className="w-full border-b border-rule bg-transparent px-4 py-3.5 text-[15px] text-ink outline-none placeholder:text-ink-3" />
            <Command.List className="scroll-thin max-h-[56vh] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-6 text-center text-[14px] text-ink-3">No circular matches “{q}”.</Command.Empty>
              {docs.length > 0 && (
                <Command.Group heading="Circulars" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-ink-3">
                  {docs.map((d) => (
                    <Command.Item key={d.id} value={d.id} onSelect={() => go(`/library/${d.id}`)} className={item}>
                      <FileText size={16} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate text-ink">{d.title}</span>
                      <RegBadge r={d.regulator} />
                      <span className="num w-[5.5rem] shrink-0 text-right text-[12.5px] text-ink-3">{fmtDate(d.date)}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {!q && (
                <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-ink-3">
                  <Command.Item value="ask" onSelect={() => go("/")} className={item}><MessageSquareText size={16} /> Ask a question</Command.Item>
                  <Command.Item value="library" onSelect={() => go("/library")} className={item}><BookOpen size={16} /> Browse the library</Command.Item>
                  <Command.Item value="quality" onSelect={() => go("/quality")} className={item}><Gauge size={16} /> Retrieval quality</Command.Item>
                  <Command.Item value="how" onSelect={() => go("/how-it-works")} className={item}><Workflow size={16} /> How it works</Command.Item>
                  <Command.Item value="theme" onSelect={() => { setDark(!dark); onOpenChange(false); }} className={item}><Moon size={16} /> Switch to {dark ? "light" : "dark"} theme</Command.Item>
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
