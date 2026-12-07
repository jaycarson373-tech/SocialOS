import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/data/store";
import { PrintButton } from "@/components/PrintButton";
import { summarise } from "@/lib/analytics";
import { compact, pct, fmtDateTime, addDays, startOfWeek, dayKey } from "@/lib/format";

export const metadata = { title: "Weekly report" };

export default async function ReportPage({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ week?: string }> }) {
  const { clientId } = await params;
  const sp = await searchParams;
  const store = await getStore();
  const client = await store.getClient(clientId);
  if (!client) notFound();

  // Report covers the last complete Monday–Sunday week unless ?week=YYYY-MM-DD is given.
  const start = sp.week ? startOfWeek(new Date(sp.week + "T00:00:00Z")) : addDays(startOfWeek(new Date()), -7);
  const end = addDays(start, 7);
  const prevStart = addDays(start, -7);

  const accounts = await store.listAccounts(clientId);
  const ids = accounts.map((a) => a.id);
  const [cur, prev, posted, upcoming] = await Promise.all([
    store.listMetrics(ids, dayKey(start), dayKey(addDays(end, -1))),
    store.listMetrics(ids, dayKey(prevStart), dayKey(addDays(start, -1))),
    store.listPosts({ clientId, from: start.toISOString(), to: end.toISOString(), statuses: ["published"] }),
    store.listPosts({ clientId, from: end.toISOString(), to: addDays(end, 7).toISOString(), statuses: ["scheduled", "in_review"] }),
  ]);
  const s = summarise(cur);
  const p = summarise(prev);
  const aMap = new Map(accounts.map((a) => [a.id, a]));
  const change = (a: number, b: number) => (b ? `${a >= b ? "+" : ""}${Math.round(((a - b) / b) * 100)}%` : "new");
  const range = `${start.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })} to ${addDays(end, -1).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`;

  return (
    <article className="print-plain mx-auto max-w-3xl">
      <div className="no-print mb-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Link href={`/reports/${clientId}?week=${dayKey(addDays(start, -7))}`} className="btn btn-quiet">
            Previous week
          </Link>
          <Link href={`/reports/${clientId}?week=${dayKey(addDays(start, 7))}`} className="btn btn-quiet">
            Next week
          </Link>
        </div>
        <PrintButton />
      </div>

      <header className="border-b border-line pb-6">
        <p className="text-sm text-muted">Weekly report for</p>
        <h1 className="mt-1 text-[2.6rem] font-semibold">{client.name}</h1>
        <p className="mt-1 text-muted">{range}</p>
      </header>

      <section className="grid grid-cols-2 gap-x-6 gap-y-8 border-b border-line py-8 sm:grid-cols-4">
        <Kpi label="Impressions" value={compact(s.impressions)} delta={change(s.impressions, p.impressions)} />
        <Kpi label="Engagement rate" value={pct(s.engagementRate)} delta={p.engagementRate ? `${s.engagementRate >= p.engagementRate ? "+" : ""}${((s.engagementRate - p.engagementRate) * 100).toFixed(1)} pts` : "new"} />
        <Kpi label="New followers" value={`${s.followersEnd - s.followersStart >= 0 ? "+" : ""}${(s.followersEnd - s.followersStart).toLocaleString("en-GB")}`} delta={`${compact(s.followersEnd)} total`} />
        <Kpi label="Posts published" value={String(posted.length)} delta={`${s.likes.toLocaleString("en-GB")} likes`} />
      </section>

      <section className="border-b border-line py-8">
        <h2 className="mb-4 text-xl font-semibold">By account</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line-soft text-left text-faint">
              <th className="py-2 font-normal">Account</th>
              <th className="py-2 text-right font-normal">Followers</th>
              <th className="py-2 text-right font-normal">Impressions</th>
              <th className="py-2 text-right font-normal">Engagement</th>
              <th className="py-2 text-right font-normal">vs last week</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => {
              const sa = summarise(cur.filter((m) => m.accountId === a.id));
              const pa = summarise(prev.filter((m) => m.accountId === a.id));
              return (
                <tr key={a.id} className="border-b border-line-soft">
                  <td className="py-2">@{a.handle}</td>
                  <td className="tnum py-2 text-right">{sa.followersEnd ? compact(sa.followersEnd) : "–"}</td>
                  <td className="tnum py-2 text-right">{compact(sa.impressions)}</td>
                  <td className="tnum py-2 text-right">{pct(sa.engagementRate)}</td>
                  <td className="tnum py-2 text-right text-muted">{change(sa.impressions, pa.impressions)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="border-b border-line py-8">
        <h2 className="mb-4 text-xl font-semibold">What went out</h2>
        {posted.length === 0 ? (
          <p className="text-sm text-muted">Nothing was published this week.</p>
        ) : (
          <ul className="space-y-4">
            {posted.map((x) => (
              <li key={x.id} className="text-sm">
                <p className="text-faint">
                  {fmtDateTime(x.publishedAt ?? x.scheduledAt)}, @{aMap.get(x.accountId)?.handle}
                </p>
                <p className="mt-0.5 leading-relaxed">{x.segments[0]}</p>
                {x.segments.length > 1 && <p className="text-xs text-faint">Thread of {x.segments.length} posts</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="py-8">
        <h2 className="mb-4 text-xl font-semibold">Next week</h2>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted">Nothing planned yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {upcoming.map((x) => (
              <li key={x.id} className="flex gap-4">
                <span className="w-40 shrink-0 text-faint">{fmtDateTime(x.scheduledAt)}</span>
                <span className="min-w-0">
                  {x.segments[0]}
                  {x.status === "in_review" && <span className="ml-2 text-xs text-review">waiting for your approval</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-8 text-xs text-faint">
          Figures come from the X API for each account. Engagement rate = (likes + replies + reposts) / impressions.
        </p>
      </section>
    </article>
  );
}

function Kpi({ label, value, delta }: { label: string; value: string; delta: string }) {
  return (
    <div>
      <p className="text-sm text-muted">{label}</p>
      <p className="font-display tnum mt-1 text-[2rem] leading-none font-semibold">{value}</p>
      <p className="tnum mt-1 text-xs text-faint">{delta}</p>
    </div>
  );
}
