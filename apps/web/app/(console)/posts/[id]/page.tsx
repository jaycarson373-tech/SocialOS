import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/data/store";
import { PageHeader, StatusPill, ClientDot, Notice, Section } from "@/components/ui";
import { Composer } from "@/components/Composer";
import { composerData } from "@/lib/composer-data";
import { config, env } from "@/lib/env";
import { fmtDateTime, toLocalInput } from "@/lib/format";
import { backToDraftAction, recordOfflineApprovalAction } from "@/app/actions";

export const metadata = { title: "Post" };

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getStore();
  const post = await store.getPost(id);
  if (!post) notFound();
  const [d, client, account, approvals, audit] = await Promise.all([
    composerData(),
    store.getClient(post.clientId),
    store.getAccount(post.accountId),
    store.listApprovals(post.clientId),
    store.listAudit(200),
  ]);
  const history = approvals.flatMap((a) => a.decisions.filter((x) => x.postId === post.id).map((x) => ({ ...x, method: a.method })));
  const trail = audit.filter((e) => e.postId === post.id);
  const locked = post.status === "published" || post.status === "publishing";

  return (
    <>
      <PageHeader
        title={locked ? "Posted" : "Edit post"}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {client && (
              <Link href={`/clients/${client.id}`} className="inline-flex items-center gap-1.5 hover:text-ink">
                <ClientDot color={client.color} /> {client.name}
              </Link>
            )}
            <span className="text-faint">@{account?.handle}</span>
            <StatusPill status={post.status} />
          </span>
        }
      />

      <div className="mb-6 space-y-3">
        {post.status === "failed" && post.error && (
          <Notice tone="danger">
            <strong className="font-medium">Publishing failed.</strong> {post.error} A task was added to the{" "}
            <Link href="/queue" className="underline">
              manual queue
            </Link>
            .
          </Notice>
        )}
        {post.status === "changes_requested" && (
          <Notice tone="warn">
            <strong className="font-medium">Client asked for changes:</strong> {post.approvalNote ?? "No note left."}
          </Notice>
        )}
        {post.status === "scheduled" && !env.postingEnabled && (
          <Notice>Approved for {fmtDateTime(post.scheduledAt)}. Posting is off (POSTING_ENABLED=false), so the worker will hold it.</Notice>
        )}
        {locked && post.xPostIds.length > 0 && (
          <Notice>
            Posted {fmtDateTime(post.publishedAt)}.{" "}
            <a className="underline" href={`https://x.com/${account?.handle}/status/${post.xPostIds[0]}`} target="_blank" rel="noreferrer">
              Open on X
            </a>
          </Notice>
        )}
      </div>

      <Composer
        accounts={d.composerAccounts}
        bannedByClient={d.bannedByClient}
        otherPosts={d.otherPosts}
        aiConfigured={config.aiConfigured}
        locked={locked}
        initial={{
          id: post.id,
          accountId: post.accountId,
          segments: post.segments,
          scheduledAt: toLocalInput(post.scheduledAt),
          aiGenerated: post.aiGenerated,
        }}
      />

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <Section title="Approval">
          {history.length === 0 ? (
            <p className="text-sm text-faint">No decisions yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {history.map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-40 shrink-0 text-faint">{fmtDateTime(h.at)}</span>
                  <span>
                    <span className={h.decision === "approved" ? "text-ok" : "text-changes"}>
                      {h.decision === "approved" ? "Approved" : "Changes requested"}
                    </span>
                    <span className="text-faint">{h.method === "operator_recorded" ? " (recorded by operator)" : " (via link)"}</span>
                    {h.note && <span className="block text-muted">{h.note}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {(post.status === "in_review" || post.status === "draft" || post.status === "changes_requested") && post.scheduledAt && (
            <form action={recordOfflineApprovalAction} className="mt-6 space-y-2 rounded-[var(--radius-panel)] border border-line-soft p-4">
              <input type="hidden" name="postId" value={post.id} />
              <label htmlFor="note" className="label">
                Client approved somewhere else?
              </label>
              <input id="note" name="note" required className="field" placeholder="Approved in Telegram, 6 Dec 14:02" />
              <p className="text-xs text-faint">Recorded in the audit log with your name. Use only when the client actually approved this exact text.</p>
              <button className="btn btn-quiet">Record approval</button>
            </form>
          )}
          {post.status === "scheduled" && (
            <form action={backToDraftAction} className="mt-6">
              <input type="hidden" name="postId" value={post.id} />
              <button className="btn btn-quiet">Unschedule and move to drafts</button>
            </form>
          )}
        </Section>

        <Section title="History">
          {trail.length === 0 ? (
            <p className="text-sm text-faint">Nothing logged yet.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {trail.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className="w-40 shrink-0 text-faint">{fmtDateTime(e.at)}</span>
                  <span className="text-muted">
                    {e.action.replace(/_/g, " ")} <span className="text-faint">by {e.actor.startsWith("client:") ? "client" : e.actor}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
