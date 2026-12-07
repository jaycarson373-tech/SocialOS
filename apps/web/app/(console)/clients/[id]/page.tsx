import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/data/store";
import { PageHeader, Section, ClientDot, Empty, TextLink } from "@/components/ui";
import { PostSlip } from "@/components/PostSlip";
import { ApprovalLink } from "@/components/ApprovalLink";
import { addAccountAction, saveVoiceAction, updateClientAction } from "@/app/actions";
import { config } from "@/lib/env";
import { DEMO_APPROVAL_TOKEN } from "@/lib/data/demo-seed";
import { fmtDateTime } from "@/lib/format";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getStore();
  const client = await store.getClient(id);
  if (!client) notFound();
  const [accounts, voice, upcoming, approvals] = await Promise.all([
    store.listAccounts(id),
    store.getVoice(id),
    store.listPosts({ clientId: id, from: new Date(Date.now() - 864e5).toISOString() }),
    store.listApprovals(id),
  ]);
  const pending = upcoming.filter((p) => p.status === "in_review").length;
  const aMap = new Map(accounts.map((a) => [a.id, a]));

  return (
    <>
      <PageHeader
        title={client.name}
        description={
          <span className="inline-flex items-center gap-2">
            <ClientDot color={client.color} /> <span className="capitalize">{client.plan}</span> plan, {accounts.length} account
            {accounts.length === 1 ? "" : "s"}
          </span>
        }
        actions={
          <>
            <Link href={`/reports/${client.id}`} className="btn btn-quiet">
              Weekly report
            </Link>
            <Link href={`/posts/new?account=${accounts[0]?.id ?? ""}`} className="btn btn-primary">
              New post
            </Link>
          </>
        }
      />

      <div className="grid gap-12 xl:grid-cols-[1fr_380px]">
        <div className="space-y-12">
          <Section title="Approval">
            <ApprovalLink clientId={client.id} pending={pending} />
            {config.demo && client.id === "c-theo" && (
              <p className="mt-3 text-sm text-faint">
                Demo: an open link already exists for Theo. <TextLink href={`/approve/${DEMO_APPROVAL_TOKEN}`}>Open the client&apos;s view</TextLink>
              </p>
            )}
            {approvals.length > 0 && (
              <ul className="mt-5 space-y-1 text-sm text-muted">
                {approvals.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    {fmtDateTime(a.createdAt)}: {a.method === "link" ? "link" : "recorded by operator"}, {a.postIds.length} post
                    {a.postIds.length === 1 ? "" : "s"}, {a.decisions.length} decided
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Coming up">
            {upcoming.length === 0 ? (
              <Empty title="Nothing planned" action={<Link href={`/posts/new?account=${accounts[0]?.id ?? ""}`} className="btn btn-quiet">Draft a post</Link>} />
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {upcoming.slice(0, 12).map((p) => (
                  <PostSlip key={p.id} post={p} client={client} account={aMap.get(p.accountId)} />
                ))}
              </div>
            )}
          </Section>

          <Section title="Voice profile" aside={<span className="text-xs text-faint">Used for AI drafts and banned-word checks</span>}>
            <form action={saveVoiceAction} className="space-y-4">
              <input type="hidden" name="clientId" value={client.id} />
              <div>
                <label htmlFor="tone" className="label">
                  Tone
                </label>
                <textarea id="tone" name="tone" rows={2} className="field" defaultValue={voice?.tone} placeholder="How they sound, in a sentence or two" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="topics" className="label">
                    Topics, comma separated
                  </label>
                  <input id="topics" name="topics" className="field" defaultValue={voice?.topics.join(", ")} />
                </div>
                <div>
                  <label htmlFor="bannedWords" className="label">
                    Banned words, comma separated
                  </label>
                  <input id="bannedWords" name="bannedWords" className="field" defaultValue={voice?.bannedWords.join(", ")} />
                </div>
              </div>
              <div>
                <label htmlFor="samplePosts" className="label">
                  Sample posts, separated by a blank line
                </label>
                <textarea id="samplePosts" name="samplePosts" rows={6} className="field" defaultValue={voice?.samplePosts.join("\n\n")} />
              </div>
              <div>
                <label htmlFor="vnotes" className="label">
                  Rules for this client
                </label>
                <textarea id="vnotes" name="notes" rows={2} className="field" defaultValue={voice?.notes} placeholder="Disclosures, no-go topics" />
              </div>
              <button className="btn btn-quiet">Save voice profile</button>
            </form>
          </Section>
        </div>

        <div className="space-y-12">
          <Section title="X accounts">
            <ul className="space-y-2">
              {accounts.map((a) => (
                <li key={a.id}>
                  <Link href={`/accounts/${a.id}`} className="flex items-center justify-between rounded-lg border border-line-soft bg-panel px-4 py-3 hover:bg-raised">
                    <span>
                      <span className="block font-medium">@{a.handle}</span>
                      <span className="text-xs text-faint">{a.displayName}</span>
                    </span>
                    <span className={`chip ${a.status === "connected" ? "border-ok/40 text-ok" : a.status === "paused" ? "text-changes" : ""}`}>
                      {a.status === "connected" ? "Connected" : a.status === "pending" ? "Not connected" : a.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <form action={addAccountAction} className="mt-4 flex gap-2">
              <input type="hidden" name="clientId" value={client.id} />
              <label htmlFor="handle" className="sr-only">
                X handle
              </label>
              <input id="handle" name="handle" required className="field" placeholder="@handle" pattern="@?[A-Za-z0-9_]{1,15}" />
              <button className="btn btn-quiet shrink-0">Add account</button>
            </form>
          </Section>

          <Section title="Details">
            <form action={updateClientAction} className="space-y-4">
              <input type="hidden" name="id" value={client.id} />
              <div>
                <label htmlFor="cname" className="label">
                  Name
                </label>
                <input id="cname" name="name" className="field" defaultValue={client.name} />
              </div>
              <div>
                <label htmlFor="cemail" className="label">
                  Contact email
                </label>
                <input id="cemail" name="contactEmail" type="email" className="field" defaultValue={client.contactEmail ?? ""} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cplan" className="label">
                    Plan
                  </label>
                  <select id="cplan" name="plan" className="field" defaultValue={client.plan}>
                    <option value="core">Core</option>
                    <option value="growth">Growth</option>
                    <option value="pro">Pro</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cstatus" className="label">
                    Status
                  </label>
                  <select id="cstatus" name="status" className="field" defaultValue={client.status}>
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="offboarded">Offboarded</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="cnotes" className="label">
                  Notes
                </label>
                <textarea id="cnotes" name="notes" rows={4} className="field" defaultValue={client.notes ?? ""} />
              </div>
              <button className="btn btn-quiet">Save details</button>
            </form>
          </Section>
        </div>
      </div>
    </>
  );
}
