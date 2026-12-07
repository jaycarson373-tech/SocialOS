import { getStore } from "@/lib/data/store";
import { PageHeader, Section } from "@/components/ui";
import { config, env } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Settings" };

// Per-request X prices (pay-per-use, checked 2026-12-06; see docs/x-rules.md).
const PRICE = { post: 0.015, postUrl: 0.2, read: 0.005, user: 0.01 };

export default async function SettingsPage() {
  const store = await getStore();
  const [accounts, posts, audit] = await Promise.all([
    store.listAccounts(),
    store.listPosts({ from: new Date().toISOString(), to: new Date(Date.now() + 30 * 864e5).toISOString() }),
    store.listAudit(30),
  ]);
  const connected = accounts.filter((a) => a.status === "connected").length;
  const segs = posts.filter((p) => ["scheduled", "in_review", "draft", "changes_requested"].includes(p.status)).flatMap((p) => p.segments);
  const withUrl = segs.filter((s) => /https?:\/\//.test(s)).length;
  const postCost = (segs.length - withUrl) * PRICE.post + withUrl * PRICE.postUrl;
  // Mentions: assume ~20 returned per account per day; metrics: one user read + ~3 post reads per account per day.
  const mentionCost = env.syncMentionsEnabled ? connected * 30 * 20 * PRICE.read : 0;
  const metricsCost = env.syncMetricsEnabled ? connected * 30 * (PRICE.user + 3 * PRICE.read) : 0;
  const total = postCost + mentionCost + metricsCost;

  const rows: [string, boolean, string][] = [
    ["Database (Supabase)", config.useSupabase, "SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. Off means in-memory demo data."],
    ["Operator sign-in", config.authRequired, config.supabaseAuth ? "Supabase Auth (SUPABASE_ANON_KEY, OPERATOR_EMAILS)" : "ADMIN_PASSWORD with a signed cookie (SESSION_SECRET)"],
    ["X OAuth", config.xConfigured, "X_CLIENT_ID, X_CLIENT_SECRET, TOKEN_ENCRYPTION_KEY, and the database"],
    ["Token encryption key", Boolean(env.tokenKey), "TOKEN_ENCRYPTION_KEY: 32 bytes, hex or base64. Server only."],
    ["AI drafting", config.aiConfigured, `ANTHROPIC_API_KEY. Model: ${env.anthropicModel} (ANTHROPIC_MODEL)`],
    ["Posting", env.postingEnabled, "POSTING_ENABLED=true lets the worker publish approved posts"],
    ["Mention sync", env.syncMentionsEnabled, "SYNC_MENTIONS_ENABLED=true lets the worker read mentions"],
    ["Metric sync", env.syncMetricsEnabled, "SYNC_METRICS_ENABLED=true lets the worker read metrics"],
  ];

  return (
    <>
      <PageHeader title="Settings" description="Configuration lives in environment variables on Vercel and Railway. This page shows what's on; it never shows secret values." />

      <div className="grid gap-12 xl:grid-cols-[1fr_360px]">
        <div className="space-y-12">
          <Section title="Configuration">
            <ul className="divide-y divide-line-soft rounded-[var(--radius-panel)] border border-line-soft bg-panel">
              {rows.map(([name, on, hint]) => (
                <li key={name} className="flex items-start gap-4 px-4 py-3">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${on ? "bg-ok" : "border border-faint"}`} aria-hidden />
                  <span className="flex-1">
                    <span className="block text-sm font-medium">
                      {name} <span className={`font-normal ${on ? "text-ok" : "text-faint"}`}>{on ? "on" : "off"}</span>
                    </span>
                    <span className="text-xs text-faint">{hint}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Audit log" aside={<span className="text-xs text-faint">Latest 30 entries</span>}>
            {audit.length === 0 ? (
              <p className="text-sm text-faint">Empty.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-line-soft text-left text-faint">
                      <th className="py-2 pr-4 font-normal">When</th>
                      <th className="py-2 pr-4 font-normal">Action</th>
                      <th className="py-2 pr-4 font-normal">Actor</th>
                      <th className="py-2 font-normal">Idempotency key</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.map((e) => (
                      <tr key={e.id} className="border-b border-line-soft">
                        <td className="py-1.5 pr-4 whitespace-nowrap text-faint">{fmtDateTime(e.at)}</td>
                        <td className="py-1.5 pr-4">{e.action.replace(/_/g, " ")}</td>
                        <td className="py-1.5 pr-4 text-muted">{e.actor}</td>
                        <td className="py-1.5 text-xs text-faint">{e.idempotencyKey ?? ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>

        <Section title="Estimated X API spend">
          <div className="panel p-5">
            <p className="font-display tnum text-[2.4rem] leading-none font-semibold">${total.toFixed(2)}</p>
            <p className="mt-1 text-sm text-muted">next 30 days, from what&apos;s on the calendar</p>
            <dl className="mt-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">{segs.length} posts and thread parts</dt>
                <dd className="tnum">${postCost.toFixed(2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">of which {withUrl} contain links</dt>
                <dd className="tnum text-faint">$0.20 each</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Mention sync, {connected} accounts</dt>
                <dd className="tnum">{env.syncMentionsEnabled ? `$${mentionCost.toFixed(2)}` : "off"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Metric sync</dt>
                <dd className="tnum">{env.syncMetricsEnabled ? `$${metricsCost.toFixed(2)}` : "off"}</dd>
              </div>
            </dl>
            <p className="mt-5 text-xs text-faint">
              Uses X pay-per-use prices checked 6 Dec 2026: $0.015 per post, $0.20 per post with a link, $0.005 per post read. Mention volume is a guess of 20 a day per account. Set a spending limit in the X Developer Console.
            </p>
          </div>
        </Section>
      </div>
    </>
  );
}
