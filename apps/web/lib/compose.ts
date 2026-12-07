/**
 * Pre-flight checks for a post. Pure functions, used on both server and client.
 * Rules come from docs/x-rules.md.
 */
export type Severity = "block" | "warn" | "info";
export interface Issue {
  severity: Severity;
  segment?: number;
  message: string;
}

const URL_RE = /\bhttps?:\/\/[^\s]+/gi;
const CASHTAG_RE = /(^|[^\w$])\$[A-Za-z][A-Za-z0-9_]{0,9}\b/g;
export const MAX_LEN = 280;

/** Approximate X weighted length: URLs count 23, wide (CJK/emoji) chars count 2. */
export function weightedLength(text: string): number {
  const noUrls = text.replace(URL_RE, "");
  const urls = text.match(URL_RE)?.length ?? 0;
  let n = 0;
  for (const ch of noUrls) {
    const cp = ch.codePointAt(0)!;
    n += cp > 0x10ff ? 2 : 1;
  }
  return n + urls * 23;
}

export function cashtags(text: string): string[] {
  return [...text.matchAll(CASHTAG_RE)].map((m) => m[0].trim());
}

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(URL_RE, "")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Jaccard similarity on word 3-grams (falls back to words for short text). */
export function similarity(a: string, b: string): number {
  const grams = (s: string) => {
    const w = normalise(s).split(" ").filter(Boolean);
    if (w.length < 4) return new Set(w);
    const out = new Set<string>();
    for (let i = 0; i < w.length - 2; i++) out.add(w.slice(i, i + 3).join(" "));
    return out;
  };
  const A = grams(a);
  const B = grams(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

export interface CheckContext {
  bannedWords?: string[];
  /** Other posts on OTHER managed accounts, to enforce X's duplicate-content rule. */
  otherPosts?: { handle: string; text: string }[];
}

export function checkPost(segments: string[], ctx: CheckContext = {}): Issue[] {
  const issues: Issue[] = [];
  const filled = segments.filter((s) => s.trim() !== "");
  if (filled.length === 0) issues.push({ severity: "block", message: "Write something before saving." });

  segments.forEach((s, i) => {
    const len = weightedLength(s);
    if (len > MAX_LEN) {
      issues.push({ severity: "block", segment: i, message: `${len}/${MAX_LEN} characters. Shorten it or split into a thread.` });
    }
    const tags = cashtags(s);
    if (tags.length > 1) {
      issues.push({
        severity: "block",
        segment: i,
        message: `${tags.length} cashtags (${tags.join(", ")}). X rejects API posts with more than one cashtag.`,
      });
    }
    if (/\bhttps?:\/\//i.test(s)) {
      issues.push({ severity: "info", segment: i, message: "Contains a link. X bills link posts at $0.20 instead of $0.015." });
    }
    for (const w of ctx.bannedWords ?? []) {
      if (!w.trim()) continue;
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])${w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu");
      if (re.test(s)) issues.push({ severity: "warn", segment: i, message: `Uses "${w}", which is on this client's banned list.` });
    }
  });

  if (segments.length > 1) {
    issues.push({
      severity: "info",
      message: "Threads post as self-replies. If X rejects a reply, the worker stops and adds a task to finish it by hand.",
    });
  }

  const head = segments[0] ?? "";
  for (const o of ctx.otherPosts ?? []) {
    if (normalise(head).length > 20 && similarity(head, o.text) >= 0.6) {
      issues.push({
        severity: "block",
        message: `Too similar to a post on @${o.handle}. X prohibits duplicate or substantially similar posts across accounts you operate. Each client's posts must be their own.`,
      });
      break;
    }
  }
  return issues;
}

export const hasBlockers = (issues: Issue[]) => issues.some((i) => i.severity === "block");
