import type { TaskKind } from "@/lib/types";

/**
 * Manual Action Queue helpers. These build x.com links the operator opens and
 * acts on by hand. Nothing here calls the X API.
 */
export function intentUrl(kind: TaskKind, target: string): string {
  const id = extractPostId(target);
  const handle = extractHandle(target);
  switch (kind) {
    case "like":
      return id ? `https://x.com/intent/like?tweet_id=${id}` : target;
    case "repost":
      return id ? `https://x.com/intent/retweet?tweet_id=${id}` : target;
    case "reply":
      return id ? `https://x.com/intent/post?in_reply_to=${id}` : target;
    case "follow":
      return handle ? `https://x.com/intent/follow?screen_name=${handle}` : target;
    default:
      return target.startsWith("http") ? target : `https://x.com/${target.replace(/^@/, "")}`;
  }
}

export function extractPostId(s: string): string | null {
  const m = s.match(/status(?:es)?\/(\d{5,25})/) ?? s.match(/tweet_id=(\d{5,25})/) ?? s.match(/in_reply_to=(\d{5,25})/);
  if (m) return m[1];
  return /^\d{5,25}$/.test(s.trim()) ? s.trim() : null;
}

export function extractHandle(s: string): string | null {
  const t = s.trim();
  const m = t.match(/screen_name=([A-Za-z0-9_]{1,15})/) ?? t.match(/x\.com\/([A-Za-z0-9_]{1,15})(?:\/status|\/?$|\?)/) ?? t.match(/twitter\.com\/([A-Za-z0-9_]{1,15})/);
  if (m && !["intent", "i", "home"].includes(m[1].toLowerCase())) return m[1];
  const h = t.match(/^@?([A-Za-z0-9_]{1,15})$/);
  return h ? h[1] : null;
}

/** Handle that authored a status URL like x.com/<handle>/status/<id>, if present. */
export function statusAuthor(s: string): string | null {
  const m = s.match(/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\//);
  return m ? m[1] : null;
}

export const TASK_LABEL: Record<TaskKind, string> = {
  reply: "Reply",
  like: "Like",
  follow: "Follow",
  repost: "Repost",
  finish_thread: "Finish thread",
  other: "Other",
};
