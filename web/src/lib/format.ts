import type { Kind, Regulator } from "./api";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDate(iso: string | null | undefined, long = false): string {
  if (!iso) return "Undated";
  const [y, m, d] = iso.split("-").map(Number);
  const full = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${d} ${long ? full[m - 1] : MONTHS[m - 1]} ${y}`;
}

export const KIND_LABEL: Record<Kind, string> = {
  notification: "Notification",
  master_direction: "Master Direction",
  circular: "Circular",
  master_circular: "Master Circular",
};

export const REG_NAME: Record<Regulator, string> = {
  RBI: "Reserve Bank of India",
  SEBI: "Securities and Exchange Board of India",
};

export function fmtInt(n: number): string {
  return n.toLocaleString("en-IN");
}

export function relDays(iso: string | null | undefined): string {
  if (!iso) return "";
  const days = Math.round((Date.now() - new Date(iso + "T00:00:00").getTime()) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return fmtDate(iso);
}

/** Read and write browser storage without ever throwing (private mode, blocked storage, sandboxed previews). */
export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(key);
      return v ? (JSON.parse(v) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable: the app still works, it just forgets */
    }
  },
};
