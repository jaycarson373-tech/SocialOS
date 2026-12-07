import Link from "next/link";
import type { Account, Client, Post } from "@/lib/types";
import { fmtTime } from "@/lib/format";
import { StatusPill } from "@/components/ui";

/**
 * A post as a "program slip": the client's colour runs down the left edge,
 * status is carried by the slip's border style and a labelled pill.
 */
export function PostSlip({
  post,
  client,
  account,
  compact = false,
}: {
  post: Post;
  client?: Client;
  account?: Account;
  compact?: boolean;
}) {
  const border =
    post.status === "draft"
      ? "border-dashed border-line"
      : post.status === "failed"
        ? "border-danger/50"
        : post.status === "published"
          ? "border-line-soft opacity-70"
          : "border-line-soft";
  return (
    <Link
      href={`/posts/${post.id}`}
      className={`group relative block overflow-hidden rounded-[var(--radius-slip)] border bg-panel py-2 pr-2.5 pl-3.5 transition-colors hover:bg-raised ${border}`}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: client?.color ?? "#7d7290" }} />
      <div className="flex items-center justify-between gap-2">
        <span className="tnum text-xs font-medium text-ink">{fmtTime(post.scheduledAt)}</span>
        {!compact && <StatusPill status={post.status} />}
      </div>
      <p className={`mt-1 text-[13px] leading-snug text-muted group-hover:text-ink ${compact ? "line-clamp-2" : "line-clamp-3"}`}>
        {post.segments[0]}
      </p>
      {compact ? (
        <div className="mt-1.5 space-y-0.5 text-xs text-faint">
          <span className="block truncate">@{account?.handle ?? "unknown"}</span>
          <span className="flex items-center gap-2">
            <StatusDot status={post.status} />
            {post.segments.length > 1 && <span className="shrink-0">{post.segments.length} parts</span>}
          </span>
        </div>
      ) : (
        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-faint">
          <span className="truncate">@{account?.handle ?? "unknown"}</span>
          {post.segments.length > 1 && <span className="shrink-0 rounded border border-line px-1">{post.segments.length}-part thread</span>}
        </div>
      )}
    </Link>
  );
}

function StatusDot({ status }: { status: Post["status"] }) {
  const map: Record<Post["status"], [string, string]> = {
    draft: ["border border-dashed border-faint", "Draft"],
    in_review: ["bg-review", "Awaiting client"],
    changes_requested: ["bg-changes", "Changes requested"],
    scheduled: ["bg-ivory", "Scheduled"],
    publishing: ["bg-ivory", "Publishing"],
    published: ["border border-faint", "Posted"],
    failed: ["bg-danger", "Failed"],
  };
  const [cls, label] = map[status];
  return (
    <span className="inline-flex items-center gap-1">
      <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${cls}`} />
      <span>{label}</span>
    </span>
  );
}
