import type { Kind, Regulator } from "../lib/api";
import { KIND_LABEL } from "../lib/format";

export function RegBadge({ r, size = "sm" }: { r: Regulator; size?: "sm" | "md" }) {
  const cls = r === "RBI" ? "bg-rbi-soft text-rbi" : "bg-sebi-soft text-sebi";
  return (
    <span className={`inline-flex items-center rounded-md font-semibold ${cls} ${size === "md" ? "px-2 py-0.5 text-[13px]" : "px-1.5 py-px text-[11.5px]"}`}>
      {r}
    </span>
  );
}

export function KindLabel({ k }: { k: Kind }) {
  return <span className="text-ink-3">{KIND_LABEL[k]}</span>;
}
