import { getStore } from "@/lib/data/store";
import { PageHeader, ClientDot, Empty } from "@/components/ui";
import { TaskForm } from "@/components/TaskForm";
import { setTaskStatusAction } from "@/app/actions";
import { TASK_LABEL } from "@/lib/manual";
import { relative } from "@/lib/format";

export const metadata = { title: "Manual queue" };

export default async function QueuePage() {
  const store = await getStore();
  const [clients, accounts, open, all] = await Promise.all([
    store.listClients(),
    store.listAccounts(),
    store.listTasks({ status: "open" }),
    store.listTasks(),
  ]);
  const cMap = new Map(clients.map((c) => [c.id, c]));
  const aMap = new Map(accounts.map((a) => [a.id, a]));
  const recent = all.filter((t) => t.status !== "open").sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? "")).slice(0, 10);

  // Group open tasks by account so the operator works one account (one X login) at a time.
  const byAccount = new Map<string, typeof open>();
  for (const t of open) byAccount.set(t.accountId, [...(byAccount.get(t.accountId) ?? []), t]);

  return (
    <>
      <PageHeader
        title="Manual queue"
        description="Likes, follows, replies and reposts are never automated. Open each one in X while signed in as that account, do it by hand, then mark it done."
      />
      <div className="grid gap-10 xl:grid-cols-[1fr_340px]">
        <div className="space-y-8">
          {open.length === 0 ? (
            <Empty title="Queue is clear">Tasks show up here from mentions, failed thread replies, and client requests.</Empty>
          ) : (
            [...byAccount.entries()].map(([accId, tasks]) => {
              const acc = aMap.get(accId);
              const client = acc ? cMap.get(acc.clientId) : undefined;
              return (
                <section key={accId}>
                  <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">
                    {client && <ClientDot color={client.color} />}@{acc?.handle}
                    <span className="text-sm font-normal text-faint">{client?.name}</span>
                  </h2>
                  <ul className="divide-y divide-line-soft rounded-[var(--radius-panel)] border border-line-soft bg-panel">
                    {tasks.map((t) => {
                      const overdue = t.dueAt && new Date(t.dueAt).getTime() < Date.now();
                      return (
                        <li key={t.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
                          <span className="w-24 shrink-0">
                            <span className={`chip ${t.kind === "finish_thread" ? "border-danger/50 text-danger" : ""}`}>{TASK_LABEL[t.kind]}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm">{t.title}</span>
                            <span className={`text-xs ${overdue ? "text-changes" : "text-faint"}`}>
                              {t.dueAt ? `Due ${relative(t.dueAt)}` : "No due time"}, from {t.source}
                            </span>
                          </span>
                          <span className="flex shrink-0 gap-2">
                            <a href={t.url} target="_blank" rel="noreferrer" className="btn btn-primary py-1.5">
                              Open in X
                            </a>
                            <form action={setTaskStatusAction}>
                              <input type="hidden" name="taskId" value={t.id} />
                              <input type="hidden" name="status" value="done" />
                              <button className="btn btn-quiet py-1.5">Done</button>
                            </form>
                            <form action={setTaskStatusAction}>
                              <input type="hidden" name="taskId" value={t.id} />
                              <input type="hidden" name="status" value="skipped" />
                              <button className="btn btn-ghost py-1.5">Skip</button>
                            </form>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })
          )}

          {recent.length > 0 && (
            <section>
              <h2 className="mb-2 text-base font-semibold">Recently finished</h2>
              <ul className="space-y-1 text-sm text-muted">
                {recent.map((t) => (
                  <li key={t.id} className="flex gap-3">
                    <span className="w-20 shrink-0 text-faint">{t.status === "done" ? "Done" : "Skipped"}</span>
                    <span className="truncate">{t.title}</span>
                    <form action={setTaskStatusAction} className="ml-auto">
                      <input type="hidden" name="taskId" value={t.id} />
                      <input type="hidden" name="status" value="open" />
                      <button className="text-xs text-faint hover:text-ink">Reopen</button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <TaskForm
          accounts={accounts
            .filter((a) => a.status !== "revoked")
            .map((a) => ({ id: a.id, label: `@${a.handle}`, group: cMap.get(a.clientId)?.name ?? "Other" }))}
        />
      </div>
    </>
  );
}
