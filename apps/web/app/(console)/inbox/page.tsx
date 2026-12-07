import Link from "next/link";
import { getStore } from "@/lib/data/store";
import { PageHeader, ClientDot, Empty } from "@/components/ui";
import { markMentionAction, mentionToTaskAction } from "@/app/actions";
import { relative } from "@/lib/format";
import { env } from "@/lib/env";

export const metadata = { title: "Mentions" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ account?: string; show?: string }> }) {
  const sp = await searchParams;
  const store = await getStore();
  const [clients, accounts, mentions] = await Promise.all([
    store.listClients(),
    store.listAccounts(),
    store.listMentions({ accountId: sp.account, limit: 300 }),
  ]);
  const cMap = new Map(clients.map((c) => [c.id, c]));
  const aMap = new Map(accounts.map((a) => [a.id, a]));
  const showAll = sp.show === "all";
  const list = showAll ? mentions : mentions.filter((m) => !m.isRead);
  const q = (o: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const merged = { account: sp.account, show: sp.show, ...o };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, v);
    return `/inbox?${u}`;
  };

  return (
    <>
      <PageHeader
        title="Mentions"
        description={
          <>
            Read-only, per account. Replies are written by hand in X: X doesn&apos;t allow automated replies to people who didn&apos;t summon the account.
            {!env.syncMentionsEnabled && " Sync is off (SYNC_MENTIONS_ENABLED=false)."}
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <form className="flex items-center gap-2" action="/inbox">
          {showAll && <input type="hidden" name="show" value="all" />}
          <label htmlFor="account" className="sr-only">
            Account
          </label>
          <select id="account" name="account" defaultValue={sp.account ?? ""} className="field w-auto py-1.5">
            <option value="">All accounts</option>
            {clients.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {accounts
                  .filter((a) => a.clientId === c.id)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      @{a.handle}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <button className="btn btn-quiet py-1.5">Filter</button>
        </form>
        <div className="inline-flex rounded-lg border border-line p-0.5">
          <Link href={q({ show: undefined })} className={`rounded-md px-3 py-1 text-sm ${!showAll ? "bg-raised" : "text-muted"}`}>
            Unread
          </Link>
          <Link href={q({ show: "all" })} className={`rounded-md px-3 py-1 text-sm ${showAll ? "bg-raised" : "text-muted"}`}>
            All
          </Link>
        </div>
      </div>

      {list.length === 0 ? (
        <Empty title={showAll ? "No mentions synced" : "You're caught up"}>
          {showAll ? "Mentions appear here once the worker syncs them." : "No unread mentions. Switch to All to see older ones."}
        </Empty>
      ) : (
        <ul className="divide-y divide-line-soft rounded-[var(--radius-panel)] border border-line-soft bg-panel">
          {list.map((m) => {
            const acc = aMap.get(m.accountId);
            const client = acc ? cMap.get(acc.clientId) : undefined;
            return (
              <li key={m.id} className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start ${m.isRead ? "opacity-70" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-medium">{m.authorName ?? m.authorHandle}</span>
                    <span className="text-faint">@{m.authorHandle}</span>
                    <span className="text-faint">{relative(m.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-[15px]">{m.text}</p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-faint">
                    {client && <ClientDot color={client.color} size={7} />} to @{acc?.handle}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <a href={`https://x.com/i/web/status/${m.xPostId}`} target="_blank" rel="noreferrer" className="btn btn-quiet py-1.5">
                    Open in X
                  </a>
                  <form action={mentionToTaskAction}>
                    <input type="hidden" name="mentionId" value={m.id} />
                    <button className="btn btn-quiet py-1.5">Queue a reply</button>
                  </form>
                  <form action={markMentionAction}>
                    <input type="hidden" name="mentionId" value={m.id} />
                    <input type="hidden" name="read" value={String(!m.isRead)} />
                    <button className="btn btn-ghost py-1.5">{m.isRead ? "Mark unread" : "Mark read"}</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
