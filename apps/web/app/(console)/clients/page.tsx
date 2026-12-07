import Link from "next/link";
import { getStore } from "@/lib/data/store";
import { PageHeader, ClientDot, Empty } from "@/components/ui";
import { createClientAction } from "@/app/actions";
import { compact } from "@/lib/format";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  const store = await getStore();
  const [clients, accounts, posts] = await Promise.all([
    store.listClients(),
    store.listAccounts(),
    store.listPosts({ from: new Date().toISOString() }),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const metrics = await store.listMetrics(
    accounts.map((a) => a.id),
    new Date(Date.now() - 864e5).toISOString().slice(0, 10),
    today,
  );
  const followers = new Map<string, number>();
  for (const m of metrics) followers.set(m.accountId, Math.max(followers.get(m.accountId) ?? 0, m.followers));

  return (
    <>
      <PageHeader title="Clients" description={`${clients.length} clients, ${accounts.length} X accounts. Each account is managed as its client's own account.`} />

      <div className="grid gap-10 xl:grid-cols-[1fr_320px]">
        <div className="overflow-x-auto">
          {clients.length === 0 ? (
            <Empty title="No clients yet">Add your first client with the form.</Empty>
          ) : (
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line-soft text-left text-faint">
                  <th className="py-2 pr-4 font-normal">Client</th>
                  <th className="py-2 pr-4 font-normal">Accounts</th>
                  <th className="py-2 pr-4 text-right font-normal">Audience</th>
                  <th className="py-2 pr-4 text-right font-normal">Upcoming</th>
                  <th className="py-2 pr-4 text-right font-normal">Awaiting</th>
                  <th className="py-2 font-normal">Plan</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => {
                  const accs = accounts.filter((a) => a.clientId === c.id);
                  const up = posts.filter((p) => p.clientId === c.id);
                  const aud = accs.reduce((s, a) => s + (followers.get(a.id) ?? 0), 0);
                  return (
                    <tr key={c.id} className="border-b border-line-soft hover:bg-panel">
                      <td className="py-3 pr-4">
                        <Link href={`/clients/${c.id}`} className="flex items-center gap-2.5 font-medium hover:underline">
                          <ClientDot color={c.color} />
                          {c.name}
                          {c.status !== "active" && <span className="chip">{c.status}</span>}
                        </Link>
                      </td>
                      <td className="py-3 pr-4 text-muted">
                        {accs.map((a) => (
                          <span key={a.id} className={`mr-2 ${a.status === "connected" ? "" : "text-faint"}`}>
                            @{a.handle}
                          </span>
                        ))}
                      </td>
                      <td className="tnum py-3 pr-4 text-right">{aud ? compact(aud) : "–"}</td>
                      <td className="tnum py-3 pr-4 text-right">{up.filter((p) => p.status === "scheduled").length}</td>
                      <td className="tnum py-3 pr-4 text-right">{up.filter((p) => p.status === "in_review").length}</td>
                      <td className="py-3 capitalize text-muted">{c.plan}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <form action={createClientAction} className="panel h-fit space-y-4 p-5">
          <h2 className="text-lg font-semibold">Add a client</h2>
          <div>
            <label htmlFor="name" className="label">
              Name
            </label>
            <input id="name" name="name" required className="field" placeholder="Their name or brand" />
          </div>
          <div>
            <label htmlFor="contactEmail" className="label">
              Contact email
            </label>
            <input id="contactEmail" name="contactEmail" type="email" className="field" />
          </div>
          <div>
            <label htmlFor="plan" className="label">
              Plan
            </label>
            <select id="plan" name="plan" className="field" defaultValue="core">
              <option value="core">Core</option>
              <option value="growth">Growth</option>
              <option value="pro">Pro</option>
            </select>
          </div>
          <div>
            <label htmlFor="notes" className="label">
              Notes
            </label>
            <textarea id="notes" name="notes" rows={3} className="field" placeholder="How they like to work, approval habits" />
          </div>
          <button className="btn btn-primary w-full">Add client</button>
        </form>
      </div>
    </>
  );
}
