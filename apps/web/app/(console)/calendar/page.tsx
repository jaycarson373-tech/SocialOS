import Link from "next/link";
import { getStore } from "@/lib/data/store";
import { PageHeader, ClientDot } from "@/components/ui";
import { PostSlip } from "@/components/PostSlip";
import { addDays, dayKey, startOfWeek, STATUS_LABEL, fmtTime } from "@/lib/format";
import type { PostStatus } from "@/lib/types";

export const metadata = { title: "Calendar" };

type SP = Promise<{ view?: string; date?: string; client?: string; status?: string }>;

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const view = sp.view === "month" ? "month" : "week";
  const anchor = sp.date ? new Date(sp.date + "T00:00:00Z") : new Date();
  const status = (sp.status && sp.status in STATUS_LABEL ? sp.status : undefined) as PostStatus | undefined;

  let start: Date;
  let end: Date;
  if (view === "week") {
    start = startOfWeek(anchor);
    end = addDays(start, 7);
  } else {
    const first = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
    start = startOfWeek(first);
    const last = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 1));
    end = addDays(startOfWeek(addDays(last, -1)), 7);
  }

  const store = await getStore();
  const [clients, accounts, posts] = await Promise.all([
    store.listClients(),
    store.listAccounts(),
    store.listPosts({ from: start.toISOString(), to: end.toISOString(), clientId: sp.client, statuses: status ? [status] : undefined }),
  ]);
  const cMap = new Map(clients.map((c) => [c.id, c]));
  const aMap = new Map(accounts.map((a) => [a.id, a]));
  const byDay = new Map<string, typeof posts>();
  for (const p of posts) {
    const k = dayKey(p.scheduledAt ?? p.createdAt);
    byDay.set(k, [...(byDay.get(k) ?? []), p]);
  }

  const qs = (o: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const merged = { view, date: dayKey(anchor), client: sp.client, status, ...o };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, v);
    return `/calendar?${u.toString()}`;
  };
  const prev = view === "week" ? addDays(start, -7) : new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - 1, 1));
  const next = view === "week" ? addDays(start, 7) : new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 1));
  const today = dayKey(new Date());
  const days: Date[] = [];
  for (let d = new Date(start); d < end; d = addDays(d, 1)) days.push(d);

  const title =
    view === "week"
      ? `${start.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} to ${addDays(end, -1).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
      : anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

  const counts = posts.reduce<Record<string, number>>((acc, p) => ((acc[p.status] = (acc[p.status] ?? 0) + 1), acc), {});

  return (
    <>
      <PageHeader
        title="Calendar"
        description={`${title}. Times in UTC. Only approved posts are published.`}
        actions={
          <Link href="/posts/new" className="btn btn-primary">
            New post
          </Link>
        }
      />

      <div className="no-print mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-line p-0.5" role="group" aria-label="View">
            {(["week", "month"] as const).map((v) => (
              <Link
                key={v}
                href={qs({ view: v })}
                aria-current={view === v ? "true" : undefined}
                className={`rounded-md px-3 py-1.5 text-sm capitalize ${view === v ? "bg-raised text-ink" : "text-muted hover:text-ink"}`}
              >
                {v}
              </Link>
            ))}
          </div>
          <Link href={qs({ date: dayKey(prev) })} className="btn btn-ghost px-2.5" aria-label="Previous">
            <Chevron dir="left" />
          </Link>
          <Link href={qs({ date: today })} className="btn btn-quiet py-1.5">
            Today
          </Link>
          <Link href={qs({ date: dayKey(next) })} className="btn btn-ghost px-2.5" aria-label="Next">
            <Chevron dir="right" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Link href={qs({ client: undefined })} className={`chip ${!sp.client ? "border-ivory-dim text-ink" : "hover:text-ink"}`}>
            All clients
          </Link>
          {clients.map((c) => (
            <Link key={c.id} href={qs({ client: c.id })} className={`chip ${sp.client === c.id ? "border-ivory-dim text-ink" : "hover:text-ink"}`}>
              <ClientDot color={c.color} size={8} />
              {c.name}
            </Link>
          ))}
        </div>
      </div>

      <div className="no-print mb-6 flex flex-wrap gap-1.5 text-xs">
        <Link href={qs({ status: undefined })} className={`chip ${!status ? "border-ivory-dim text-ink" : "hover:text-ink"}`}>
          Any status
        </Link>
        {(Object.keys(STATUS_LABEL) as PostStatus[])
          .filter((k) => k !== "publishing")
          .map((k) => (
            <Link key={k} href={qs({ status: k })} className={`chip ${status === k ? "border-ivory-dim text-ink" : "hover:text-ink"}`}>
              {STATUS_LABEL[k]}
              <span className="tnum text-faint">{counts[k] ?? 0}</span>
            </Link>
          ))}
      </div>

      {view === "week" ? (
        <div className="grid gap-3 md:grid-cols-7">
          {days.map((d) => {
            const k = dayKey(d);
            const list = byDay.get(k) ?? [];
            const isToday = k === today;
            return (
              <div key={k} className="min-w-0">
                <div className={`mb-2 flex items-baseline gap-2 border-b pb-2 ${isToday ? "border-now" : "border-line-soft"}`}>
                  <span className="text-sm text-muted">{d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}</span>
                  <span className={`font-display tnum text-xl font-semibold ${isToday ? "text-now" : ""}`}>{d.getUTCDate()}</span>
                  <Link href={`/posts/new?date=${k}`} className="no-print ml-auto text-xs text-faint hover:text-ink" aria-label={`New post on ${k}`}>
                    Add
                  </Link>
                </div>
                <div className="space-y-2">
                  {list.length === 0 && <p className="py-2 text-xs text-faint md:py-6 md:text-center">Open</p>}
                  {list.map((p) => (
                    <PostSlip key={p.id} post={p} client={cMap.get(p.clientId)} account={aMap.get(p.accountId)} compact />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[760px] grid-cols-7 border-t border-l border-line-soft">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="border-r border-b border-line-soft px-2 py-1.5 text-xs text-faint">
                {d}
              </div>
            ))}
            {days.map((d) => {
              const k = dayKey(d);
              const list = byDay.get(k) ?? [];
              const inMonth = d.getUTCMonth() === anchor.getUTCMonth();
              return (
                <div key={k} className={`min-h-[118px] border-r border-b border-line-soft p-1.5 ${inMonth ? "" : "bg-night/60 opacity-50"}`}>
                  <Link
                    href={qs({ view: "week", date: k })}
                    className={`tnum mb-1 inline-block rounded px-1 text-sm ${k === today ? "bg-now text-night" : "text-muted hover:text-ink"}`}
                  >
                    {d.getUTCDate()}
                  </Link>
                  <ul className="space-y-0.5">
                    {list.slice(0, 4).map((p) => (
                      <li key={p.id}>
                        <Link href={`/posts/${p.id}`} className="flex items-center gap-1.5 rounded px-1 py-0.5 text-xs hover:bg-raised">
                          <ClientDot color={cMap.get(p.clientId)?.color ?? "#777"} size={6} />
                          <span className="tnum text-faint">{fmtTime(p.scheduledAt)}</span>
                          <span className={`truncate ${p.status === "published" ? "text-faint" : p.status === "failed" ? "text-danger" : "text-muted"}`}>
                            {p.segments[0]}
                          </span>
                        </Link>
                      </li>
                    ))}
                    {list.length > 4 && (
                      <li>
                        <Link href={qs({ view: "week", date: k })} className="px-1 text-xs text-faint hover:text-ink">
                          {list.length - 4} more
                        </Link>
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d={dir === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}
