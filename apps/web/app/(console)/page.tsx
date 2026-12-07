import Link from "next/link";
import { getStore } from "@/lib/data/store";
import { PageHeader, Section, Empty, ClientDot, TextLink } from "@/components/ui";
import { PostSlip } from "@/components/PostSlip";
import { fmtTime, relative } from "@/lib/format";
import { config, env } from "@/lib/env";

export default async function TodayPage() {
  const store = await getStore();
  const now = new Date();
  const from = new Date(now.getTime() - 6 * 3600e3).toISOString();
  const to = new Date(now.getTime() + 30 * 3600e3).toISOString();
  const [clients, accounts, window, allUpcoming, tasks, mentions, audit] = await Promise.all([
    store.listClients(),
    store.listAccounts(),
    store.listPosts({ from, to }),
    store.listPosts({ from: now.toISOString(), statuses: ["in_review", "changes_requested", "failed", "draft"] }),
    store.listTasks({ status: "open" }),
    store.listMentions({ limit: 300 }),
    store.listAudit(8),
  ]);
  const failed = await store.listPosts({ statuses: ["failed"] });
  const cMap = new Map(clients.map((c) => [c.id, c]));
  const aMap = new Map(accounts.map((a) => [a.id, a]));
  const awaiting = allUpcoming.filter((p) => p.status === "in_review");
  const changes = allUpcoming.filter((p) => p.status === "changes_requested");
  const unread = mentions.filter((m) => !m.isRead);
  const dueTasks = tasks.filter((t) => !t.dueAt || new Date(t.dueAt).getTime() < now.getTime() + 24 * 3600e3);

  const past = window.filter((p) => new Date(p.scheduledAt!).getTime() < now.getTime());
  const next = window.filter((p) => new Date(p.scheduledAt!).getTime() >= now.getTime());

  const todo: { n: number; label: string; hint: string; href: string; tone: string }[] = [
    { n: changes.length, label: "Changes requested", hint: "Clients asked for edits", href: "/calendar?status=changes_requested", tone: "bg-changes" },
    { n: failed.length, label: "Failed posts", hint: "Need a look before anything else", href: "/calendar?status=failed", tone: "bg-danger" },
    { n: dueTasks.length, label: "Manual actions", hint: "Likes, follows and replies to do by hand", href: "/queue", tone: "bg-ivory" },
    { n: awaiting.length, label: "Awaiting clients", hint: "Sent for approval, no answer yet", href: "/calendar?status=in_review", tone: "bg-review" },
    { n: unread.length, label: "Unread mentions", hint: "Across all accounts", href: "/inbox", tone: "bg-faint" },
  ];

  return (
    <>
      <PageHeader
        title="Today"
        description={
          <>
            {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}. {(() => {
              const n = next.filter((p) => p.status === "scheduled").length;
              return `${n === 0 ? "No" : n} approved post${n === 1 ? "" : "s"} ${n === 1 ? "goes" : "go"} out in the next 30 hours`;
            })()}
            {env.postingEnabled ? "." : ". Posting is off, so the worker holds everything until you turn it on."}
          </>
        }
        actions={
          <Link href="/posts/new" className="btn btn-primary">
            New post
          </Link>
        }
      />

      {config.demo && (
        <div className="mb-8 rounded-[var(--radius-panel)] border border-changes/30 bg-changes/5 px-5 py-4 text-sm text-muted">
          You&apos;re looking at demo data: five fictional clients, in memory, nothing reaches X. Add <code className="text-ink">SUPABASE_URL</code> and{" "}
          <code className="text-ink">SUPABASE_SERVICE_ROLE_KEY</code> to use a real database. <TextLink href="/settings">See setup</TextLink>
        </div>
      )}

      <div className="grid gap-10 xl:grid-cols-[1fr_340px]">
        <Section title="Run sheet" aside={<TextLink href="/calendar">Open calendar</TextLink>}>
          {window.length === 0 ? (
            <Empty title="Nothing scheduled in the next 30 hours" action={<Link href="/posts/new" className="btn btn-quiet">Draft a post</Link>}>
              Draft something, send it to the client, and it lands here once they approve.
            </Empty>
          ) : (
            <ol className="relative border-l border-line-soft pl-6">
              {past.map((p) => (
                <li key={p.id} className="relative mb-3">
                  <span aria-hidden className="absolute top-3 -left-[29px] h-2 w-2 rounded-full border border-faint bg-night" />
                  <PostSlip post={p} client={cMap.get(p.clientId)} account={aMap.get(p.accountId)} />
                </li>
              ))}
              <li className="relative my-5" aria-label={`Now, ${fmtTime(now.toISOString())} UTC`}>
                <span aria-hidden className="absolute top-1/2 -left-[31px] h-3 w-3 -translate-y-1/2 rounded-full bg-now shadow-[0_0_0_4px_rgba(255,107,94,0.18)]" />
                <div className="flex items-center gap-3">
                  <span className="tnum text-xs font-semibold text-now">Now {fmtTime(now.toISOString())} UTC</span>
                  <span aria-hidden className="h-px flex-1 bg-now/40" />
                </div>
              </li>
              {next.map((p) => (
                <li key={p.id} className="relative mb-3">
                  <span aria-hidden className="absolute top-3 -left-[29px] h-2 w-2 rounded-full bg-line" />
                  <PostSlip post={p} client={cMap.get(p.clientId)} account={aMap.get(p.accountId)} />
                </li>
              ))}
            </ol>
          )}
        </Section>

        <div className="space-y-10">
          <Section title="Needs you">
            <ul className="divide-y divide-line-soft rounded-[var(--radius-panel)] border border-line-soft bg-panel">
              {todo.map((t) => (
                <li key={t.label}>
                  <Link href={t.href} className="flex items-center gap-4 px-4 py-3 hover:bg-raised">
                    <span className="font-display tnum w-9 text-2xl font-semibold">{t.n}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <span aria-hidden className={`h-2 w-2 rounded-full ${t.tone}`} />
                        {t.label}
                      </span>
                      <span className="block truncate text-xs text-faint">{t.hint}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Clients">
            <ul className="space-y-1">
              {clients.map((c) => {
                const accs = accounts.filter((a) => a.clientId === c.id);
                return (
                  <li key={c.id}>
                    <Link href={`/clients/${c.id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-raised">
                      <ClientDot color={c.color} />
                      <span className="flex-1 truncate">{c.name}</span>
                      <span className="text-xs text-faint">
                        {accs.length} account{accs.length === 1 ? "" : "s"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="Recent activity">
            {audit.length === 0 ? (
              <p className="text-sm text-faint">No activity yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {audit.map((e) => (
                  <li key={e.id} className="flex gap-3">
                    <span className="tnum w-16 shrink-0 text-xs text-faint">{relative(e.at)}</span>
                    <span className="text-muted">
                      <span className="text-ink">{e.action.replace(/_/g, " ")}</span>
                      {e.accountId && aMap.get(e.accountId) ? ` on @${aMap.get(e.accountId)!.handle}` : ""}
                      <span className="text-faint"> by {e.actor.startsWith("client:") ? "client" : e.actor}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
