import { getStore } from "@/lib/data/store";
import { sha256 } from "@/lib/crypto";
import { decideAction } from "@/app/actions";
import { fmtDateTime } from "@/lib/format";
import { config } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review posts", robots: { index: false, follow: false } };

export default async function ApprovePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = await getStore();
  const ap = await store.getApprovalByHash(sha256(token));
  const expired = !ap || ap.status !== "open" || new Date(ap.expiresAt).getTime() < Date.now();

  if (expired) {
    return (
      <Frame>
        <h1 className="text-3xl font-semibold">This link has expired</h1>
        <p className="mt-2 text-muted">Ask your account manager for a fresh approval link.</p>
      </Frame>
    );
  }

  const [client, accounts, posts] = await Promise.all([
    store.getClient(ap.clientId),
    store.listAccounts(ap.clientId),
    Promise.all(ap.postIds.map((id) => store.getPost(id))),
  ]);
  const aMap = new Map(accounts.map((a) => [a.id, a]));
  const list = posts.filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.clientId === ap.clientId);
  const waiting = list.filter((p) => p.status === "in_review").length;

  return (
    <Frame>
      {config.demo && <p className="mb-4 inline-block rounded-full border border-changes/50 px-2 py-0.5 text-xs text-changes">Demo</p>}
      <h1 className="text-[2.2rem] font-semibold">Hi {client?.name.split(" ")[0]}, {waiting ? `${waiting} post${waiting === 1 ? "" : "s"} to review` : "you're all done"}</h1>
      <p className="mt-2 max-w-xl text-muted">
        Approve the ones you&apos;re happy with. Approved posts go out from your account at the time shown (UTC). Anything you don&apos;t approve stays unpublished.
      </p>

      <ul className="mt-10 space-y-6">
        {list.map((p) => {
          const decided = ap.decisions.find((d) => d.postId === p.id);
          return (
            <li key={p.id} className="rounded-[var(--radius-panel)] border border-line-soft bg-panel p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium">@{aMap.get(p.accountId)?.handle}</span>
                <span className="tnum text-muted">{fmtDateTime(p.scheduledAt)}</span>
              </div>
              <div className="space-y-3">
                {p.segments.map((s, i) => (
                  <p key={i} className={`text-[16px] leading-relaxed whitespace-pre-wrap ${i > 0 ? "border-l-2 border-line pl-3 text-muted" : ""}`}>
                    {s}
                  </p>
                ))}
              </div>

              {p.status === "in_review" ? (
                <div className="mt-5 flex flex-col gap-3 border-t border-line-soft pt-4 sm:flex-row sm:items-start">
                  <form action={decideAction}>
                    <input type="hidden" name="token" value={token} />
                    <input type="hidden" name="postId" value={p.id} />
                    <input type="hidden" name="decision" value="approved" />
                    <button className="btn btn-primary">Approve</button>
                  </form>
                  <form action={decideAction} className="flex flex-1 flex-col gap-2 sm:flex-row">
                    <input type="hidden" name="token" value={token} />
                    <input type="hidden" name="postId" value={p.id} />
                    <input type="hidden" name="decision" value="changes_requested" />
                    <label htmlFor={`note-${p.id}`} className="sr-only">
                      What should change?
                    </label>
                    <input id={`note-${p.id}`} name="note" className="field" placeholder="What should change?" />
                    <button className="btn btn-quiet shrink-0">Request changes</button>
                  </form>
                </div>
              ) : (
                <p className={`mt-4 border-t border-line-soft pt-3 text-sm ${p.status === "changes_requested" ? "text-changes" : "text-ok"}`}>
                  {p.status === "changes_requested"
                    ? `You asked for changes${decided?.note ? `: "${decided.note}"` : "."}`
                    : p.status === "published"
                      ? "Posted."
                      : p.status === "scheduled"
                        ? "Approved. It will go out at the time above."
                        : "No longer waiting for approval."}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <section className="mt-12 border-t border-line-soft pt-6 text-sm text-muted">
        <h2 className="mb-2 text-base font-semibold text-ink">What happens on your account</h2>
        <p>
          Your account manager publishes only posts you approve, at the approved time, through X&apos;s official API. Likes, follows, replies and reposts are never automated. You can pause or revoke access at any time in X under Settings, Security and account access, Apps and sessions, or by telling your manager.
        </p>
      </section>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-12 sm:py-16">
      <p className="mb-10 text-sm text-faint">Social OS approval</p>
      {children}
    </main>
  );
}
