import type { PostStatus } from "@/lib/types";

export const STATUS_LABEL: Record<PostStatus, string> = {
  draft: "Draft",
  in_review: "Awaiting client",
  changes_requested: "Changes requested",
  scheduled: "Scheduled",
  publishing: "Publishing",
  published: "Posted",
  failed: "Failed",
};

export function fmtTime(isoStr?: string | null): string {
  if (!isoStr) return "Unscheduled";
  return new Date(isoStr).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

export function fmtDate(isoStr?: string | null, opts: Intl.DateTimeFormatOptions = {}): string {
  if (!isoStr) return "Not set";
  return new Date(isoStr).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC", ...opts });
}

export function fmtDateTime(isoStr?: string | null): string {
  if (!isoStr) return "Not scheduled";
  return `${fmtDate(isoStr, { weekday: "short" })}, ${fmtTime(isoStr)} UTC`;
}

export function relative(isoStr: string, now = Date.now()): string {
  const diff = new Date(isoStr).getTime() - now;
  const abs = Math.abs(diff);
  const m = Math.round(abs / 60e3);
  const h = Math.round(abs / 3600e3);
  const d = Math.round(abs / 864e5);
  const txt = m < 60 ? `${m}m` : h < 36 ? `${h}h` : `${d}d`;
  return diff >= 0 ? `in ${txt}` : `${txt} ago`;
}

export function compact(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 10_000) return Math.round(n / 1000) + "k";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return String(n);
}

export function pct(n: number): string {
  return (n * 100).toFixed(1) + "%";
}

/** Monday 00:00 UTC of the week containing d. */
export function startOfWeek(d: Date): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - dow);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x;
}

export const dayKey = (d: Date | string) => (typeof d === "string" ? d : d.toISOString()).slice(0, 10);

/** Value for <input type="datetime-local"> in UTC. */
export function toLocalInput(isoStr?: string | null): string {
  return isoStr ? isoStr.slice(0, 16) : "";
}
