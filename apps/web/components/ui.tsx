import Link from "next/link";
import type { PostStatus } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/format";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-[2rem] font-semibold sm:text-[2.4rem]">{title}</h1>
        {description && <p className="mt-2 text-muted">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function ClientDot({ color, size = 10 }: { color: string; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ background: color, width: size, height: size }} />;
}

const STATUS_STYLE: Record<PostStatus, { cls: string; glyph: string }> = {
  draft: { cls: "border-dashed border-faint text-muted", glyph: "M5 19l4-1 10-10-3-3L6 15z" },
  in_review: { cls: "border-review/60 text-review", glyph: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" },
  changes_requested: { cls: "border-changes/60 text-changes", glyph: "M4 4l16 16M4 20L20 4" },
  scheduled: { cls: "border-ivory/50 bg-ivory/10 text-ivory", glyph: "M5 12l4 4 10-10" },
  publishing: { cls: "border-ivory/50 text-ivory", glyph: "M12 3v12M6 9l6-6 6 6" },
  published: { cls: "border-line text-faint", glyph: "M4 12l5 5L20 6" },
  failed: { cls: "border-danger/60 bg-danger/10 text-danger", glyph: "M12 8v5M12 16v.01M12 3l9 17H3z" },
};

export function StatusPill({ status }: { status: PostStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap ${s.cls}`}>
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={s.glyph} />
      </svg>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-dashed border-line px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Section({ title, aside, children, className = "" }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-sm text-ivory-dim underline decoration-line underline-offset-4 hover:text-ivory hover:decoration-ivory-dim">
      {children}
    </Link>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "danger"; children: React.ReactNode }) {
  const cls =
    tone === "danger"
      ? "border-danger/40 bg-danger/10 text-ink"
      : tone === "warn"
        ? "border-changes/40 bg-changes/10 text-ink"
        : "border-line bg-raised/60 text-muted";
  return <div className={`rounded-lg border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}
