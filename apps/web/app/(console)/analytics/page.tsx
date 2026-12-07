import Link from "next/link";
import { getStore } from "@/lib/data/store";
import { PageHeader, ClientDot, Section } from "@/components/ui";
import { BarChart, LineChart } from "@/components/charts";
import { summarise, dailySeries, daysAgo } from "@/lib/analytics";
import { compact, pct } from "@/lib/format";
import { env } from "@/lib/env";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const sp = await searchParams;
  const store = await getStore();
  const [clients, accounts] = await Promise.all([store.listClients(), store.listAccounts()]);
  const metrics = await store.listMetrics(
    accounts.map((a) => a.id),
    daysAgo(27),
    daysAgo(0),
  );
  const focus = clients.find((c) => c.id === sp.client) ?? clients[0];
  const focusAccIds = new Set(accounts.filter((a) => a.clientId === focus?.id).map((a) => a.id));
  const focusRows = metrics.filter((m) => focusAccIds.has(m.accountId));

  return (
    <>
      <PageHeader
        title="Analytics"
        description={`Last 28 days, per account and per client.${env.syncMetricsEnabled ? "" : " Metric sync is off (SYNC_METRICS_ENABLED=false); figures shown are whatever was last synced."}`}
      />

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-line-soft text-left text-faint">
              <th className="py-2 pr-4 font-normal">Client and accounts</th>
              <th className="py-2 pr-4 text-right font-normal">Followers</th>
              <th className="py-2 pr-4 text-right font-normal">Change</th>
              <th className="py-2 pr-4 text-right font-normal">Impressions</th>
              <th className="py-2 pr-4 text-right font-normal">Engagement</th>
              <th className="py-2 pr-4 text-right font-normal">Posts</th>
              <th className="py-2 font-normal" />
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => {
              const accs = accounts.filter((a) => a.clientId === c.id);
              const rows = metrics.filter((m) => accs.some((a) => a.id === m.accountId));
              const s = summarise(rows);
              return [
                <tr key={c.id} className="border-b border-line-soft bg-panel/60">
                  <td className="py-2.5 pr-4 font-medium">
                    <Link href={`/analytics?client=${c.id}`} className="inline-flex items-center gap-2 hover:underline">
                      <ClientDot color={c.color} />
                      {c.name}
                    </Link>
                  </td>
                  <Cells s={s} />
                  <td className="py-2.5 text-right">
                    <Link href={`/reports/${c.id}`} className="text-xs text-faint hover:text-ink">
                      Weekly report
                    </Link>
                  </td>
                </tr>,
                ...accs.map((a) => {
                  const s2 = summarise(rows.filter((m) => m.accountId === a.id));
                  return (
                    <tr key={a.id} className="border-b border-line-soft text-muted">
                      <td className="py-2 pr-4 pl-5">
                        <Link href={`/accounts/${a.id}`} className="hover:text-ink">
                          @{a.handle}
                        </Link>
                      </td>
                      <Cells s={s2} />
                      <td />
                    </tr>
                  );
                }),
              ];
            })}
          </tbody>
        </table>
      </div>

      {focus && (
        <Section title={`${focus.name}, all accounts`} className="mt-12">
          <div className="mb-4 flex flex-wrap gap-1.5">
            {clients.map((c) => (
              <Link key={c.id} href={`/analytics?client=${c.id}`} className={`chip ${c.id === focus.id ? "border-ivory-dim text-ink" : "hover:text-ink"}`}>
                <ClientDot color={c.color} size={8} />
                {c.name}
              </Link>
            ))}
          </div>
          <div className="grid gap-10 md:grid-cols-2">
            <BarChart title="Impressions per day" data={dailySeries(focusRows, "impressions")} />
            <LineChart title="Followers, all accounts" data={dailySeries(focusRows, "followers")} />
            <BarChart title="Likes per day" data={dailySeries(focusRows, "likes")} />
            <BarChart title="Posts per day" data={dailySeries(focusRows, "posts")} />
          </div>
        </Section>
      )}
    </>
  );
}

function Cells({ s }: { s: ReturnType<typeof summarise> }) {
  const d = s.followersEnd - s.followersStart;
  return (
    <>
      <td className="tnum py-2 pr-4 text-right">{s.followersEnd ? compact(s.followersEnd) : "–"}</td>
      <td className={`tnum py-2 pr-4 text-right ${d > 0 ? "text-ok" : d < 0 ? "text-changes" : ""}`}>
        {s.followersEnd ? `${d >= 0 ? "+" : ""}${d.toLocaleString("en-GB")}` : "–"}
      </td>
      <td className="tnum py-2 pr-4 text-right">{s.impressions ? compact(s.impressions) : "–"}</td>
      <td className="tnum py-2 pr-4 text-right">{s.impressions ? pct(s.engagementRate) : "–"}</td>
      <td className="tnum py-2 pr-4 text-right">{s.posts}</td>
    </>
  );
}
