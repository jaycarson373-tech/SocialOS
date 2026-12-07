import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/data/store";
import { PageHeader, Section, ClientDot, Notice, Empty } from "@/components/ui";
import { BarChart, LineChart } from "@/components/charts";
import { summarise, dailySeries, daysAgo } from "@/lib/analytics";
import { recordConsentAction, setAccountStatusAction, demoConnectAction } from "@/app/actions";
import { config } from "@/lib/env";
import { compact, fmtDateTime, pct, relative } from "@/lib/format";

export default async function AccountPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; connected?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const store = await getStore();
  const account = await store.getAccount(id);
  if (!account) notFound();
  const [client, metrics, mentions, tasks] = await Promise.all([
    store.getClient(account.clientId),
    store.listMetrics([id], daysAgo(27), daysAgo(0)),
    store.listMentions({ accountId: id, limit: 8 }),
    store.listTasks({ accountId: id, status: "open" }),
  ]);
  const s = summarise(metrics);
  const consent = account.consent;
  const consentOk = Boolean(consent.scheduledPosts);

  return (
    <>
      <PageHeader
        title={`@${account.handle}`}
        description={
          client && (
            <Link href={`/clients/${client.id}`} className="inline-flex items-center gap-2 hover:text-ink">
              <ClientDot color={client.color} /> {client.name}&apos;s account
            </Link>
          )
        }
        actions={
          <>
            <a href={`https://x.com/${account.handle}`} target="_blank" rel="noreferrer" className="btn btn-quiet">
              Open on X
            </a>
            <Link href={`/posts/new?account=${account.id}`} className="btn btn-primary">
              New post
            </Link>
          </>
        }
      />

      {sp.error && (
        <div className="mb-6">
          <Notice tone="danger">{sp.error}</Notice>
        </div>
      )}
      {sp.connected && (
        <div className="mb-6">
          <Notice>Connected. Tokens are encrypted and stored server-side.</Notice>
        </div>
      )}

      <div className="grid gap-12 xl:grid-cols-[1fr_380px]">
        <div className="space-y-12">
          <Section title="Last 28 days" aside={account.lastMetricsSyncAt && <span className="text-xs text-faint">Synced {relative(account.lastMetricsSyncAt)}</span>}>
            {metrics.length === 0 ? (
              <Empty title="No metrics yet">The worker pulls daily metrics once the account is connected and SYNC_METRICS_ENABLED=true.</Empty>
            ) : (
              <>
                <dl className="mb-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
                  <Stat label="Followers" value={compact(s.followersEnd)} sub={`${s.followersEnd - s.followersStart >= 0 ? "+" : ""}${(s.followersEnd - s.followersStart).toLocaleString("en-GB")}`} />
                  <Stat label="Impressions" value={compact(s.impressions)} />
                  <Stat label="Engagement rate" value={pct(s.engagementRate)} />
                  <Stat label="Posts" value={String(s.posts)} />
                </dl>
                <div className="grid gap-8 md:grid-cols-2">
                  <BarChart title="Impressions per day" data={dailySeries(metrics, "impressions")} />
                  <LineChart title="Followers" data={dailySeries(metrics, "followers")} />
                </div>
              </>
            )}
          </Section>

          <Section title="Recent mentions" aside={<Link href="/inbox" className="text-sm text-faint hover:text-ink">All mentions</Link>}>
            {mentions.length === 0 ? (
              <p className="text-sm text-faint">No mentions synced.</p>
            ) : (
              <ul className="divide-y divide-line-soft">
                {mentions.map((m) => (
                  <li key={m.id} className="py-2.5 text-sm">
                    <span className="font-medium">@{m.authorHandle}</span> <span className="text-faint">{relative(m.createdAt)}</span>
                    <p className="text-muted">{m.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-10">
          <Section title="Connection">
            <div className="panel space-y-3 p-5 text-sm">
              <p>
                Status:{" "}
                <span className={account.status === "connected" ? "text-ok" : account.status === "paused" ? "text-changes" : "text-muted"}>
                  {account.status === "pending" ? "Not connected" : account.status}
                </span>
              </p>
              {account.hasToken && (
                <p className="text-muted">
                  Scopes: {account.scopes.join(", ") || "none"}. Token refreshes automatically
                  {account.tokenExpiresAt ? `, current one expires ${relative(account.tokenExpiresAt)}` : ""}.
                </p>
              )}
              <p className="text-xs text-faint">
                Social OS asks X only for read and post access. It never asks for like or follow permission, so it can&apos;t do either.
              </p>

              {account.status !== "connected" && account.status !== "paused" &&
                (!consentOk ? (
                  <p className="text-changes">Record the client&apos;s consent below before connecting.</p>
                ) : config.xConfigured ? (
                  <a href={`/api/x/connect?account=${account.id}`} className="btn btn-primary">
                    Connect with X
                  </a>
                ) : (
                  <form action={demoConnectAction} className="space-y-2">
                    <input type="hidden" name="accountId" value={account.id} />
                    <button className="btn btn-quiet">Simulate connection (demo)</button>
                    <p className="text-xs text-faint">X OAuth isn&apos;t configured. Set X_CLIENT_ID, X_CLIENT_SECRET, TOKEN_ENCRYPTION_KEY and Supabase to connect for real.</p>
                  </form>
                ))}

              {(account.status === "connected" || account.status === "paused") && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <form action={setAccountStatusAction}>
                    <input type="hidden" name="accountId" value={account.id} />
                    <input type="hidden" name="status" value={account.status === "paused" ? "connected" : "paused"} />
                    <button className="btn btn-quiet">{account.status === "paused" ? "Resume publishing" : "Pause publishing"}</button>
                  </form>
                  <form action={setAccountStatusAction}>
                    <input type="hidden" name="accountId" value={account.id} />
                    <input type="hidden" name="status" value="revoked" />
                    <button className="btn btn-danger">Disconnect</button>
                  </form>
                </div>
              )}
            </div>
          </Section>

          <Section title="Client consent">
            <form action={recordConsentAction} className="panel space-y-3 p-5 text-sm">
              <input type="hidden" name="accountId" value={account.id} />
              <p className="text-muted">
                X says OAuth alone isn&apos;t consent for automated actions. Confirm with the client exactly what happens on their account.
              </p>
              <Check name="scheduledPosts" checked={consent.scheduledPosts} label="Publish posts and threads they approved, at the approved time" />
              <Check name="readMentions" checked={consent.readMentions} label="Read their mentions (read only, no automated replies)" />
              <Check name="readMetrics" checked={consent.readMetrics} label="Read post and follower metrics for reports" />
              <p className="text-xs text-faint">
                Not automated, ever: likes, follows, replies, reposts, DMs. Those are done by hand from the manual queue.
              </p>
              <label htmlFor="cnote" className="label pt-1">
                How they agreed
              </label>
              <input id="cnote" name="note" className="field" defaultValue={consent.note} placeholder="Signed agreement v1, onboarding call 2 Dec" />
              {consent.recordedAt && (
                <p className="text-xs text-faint">
                  Last recorded {fmtDateTime(consent.recordedAt)} by {consent.recordedBy}.
                </p>
              )}
              <button className="btn btn-quiet">Save consent</button>
            </form>
          </Section>

          <Section title="Open manual tasks">
            {tasks.length === 0 ? (
              <p className="text-sm text-faint">None.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {tasks.map((t) => (
                  <li key={t.id} className="text-muted">
                    {t.title}
                  </li>
                ))}
              </ul>
            )}
            <Link href="/queue" className="mt-2 inline-block text-sm text-faint hover:text-ink">
              Go to the queue
            </Link>
          </Section>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-display tnum mt-1 text-[1.9rem] leading-none font-semibold">
        {value}
        {sub && <span className={`ml-2 font-sans text-sm font-normal ${sub.startsWith("-") ? "text-changes" : "text-ok"}`}>{sub}</span>}
      </dd>
    </div>
  );
}

function Check({ name, checked, label }: { name: string; checked?: boolean; label: string }) {
  return (
    <label className="flex items-start gap-2.5">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-1 accent-[#ece3ff]" />
      <span>{label}</span>
    </label>
  );
}
