"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { savePostAction, type SaveResult } from "@/app/actions";
import { checkPost, hasBlockers, weightedLength, MAX_LEN, type Issue } from "@/lib/compose";

export interface ComposerAccount {
  id: string;
  handle: string;
  clientId: string;
  clientName: string;
  connected: boolean;
}

export function Composer({
  accounts,
  bannedByClient,
  otherPosts,
  initial,
  aiConfigured,
  locked,
}: {
  accounts: ComposerAccount[];
  bannedByClient: Record<string, string[]>;
  otherPosts: { accountId: string; handle: string; text: string; postId: string }[];
  initial: { id?: string; accountId?: string; segments: string[]; scheduledAt?: string; aiGenerated?: boolean };
  aiConfigured: boolean;
  locked?: boolean;
}) {
  const router = useRouter();
  const [accountId, setAccountId] = useState(
    (initial.accountId && accounts.some((a) => a.id === initial.accountId) ? initial.accountId : undefined) ??
      accounts.find((a) => a.connected)?.id ??
      accounts[0]?.id ??
      "",
  );
  const [segments, setSegments] = useState<string[]>(initial.segments.length ? initial.segments : [""]);
  const [scheduledAt, setScheduledAt] = useState(initial.scheduledAt ?? "");
  const [aiGenerated, setAiGenerated] = useState(Boolean(initial.aiGenerated));
  const [state, formAction, pending] = useActionState<SaveResult | null, FormData>(async (prev, fd) => {
    const r = await savePostAction(prev, fd);
    if (r.ok && r.postId && !initial.id) router.replace(`/posts/${r.postId}`);
    else router.refresh();
    return r;
  }, null);

  const account = accounts.find((a) => a.id === accountId);
  const issues: Issue[] = useMemo(
    () =>
      checkPost(segments, {
        bannedWords: account ? bannedByClient[account.clientId] : [],
        otherPosts: otherPosts.filter((o) => o.postId !== initial.id),
      }),
    [segments, account, bannedByClient, otherPosts, initial.id],
  );
  const blocked = hasBlockers(issues);
  const isEmpty = segments.every((x) => x.trim() === "");
  const shown = isEmpty ? [] : issues;

  const setSeg = (i: number, v: string) => setSegments((s) => s.map((x, j) => (j === i ? v : x)));
  const addSeg = () => setSegments((s) => [...s, ""]);
  const removeSeg = (i: number) => setSegments((s) => (s.length === 1 ? s : s.filter((_, j) => j !== i)));

  // Group accounts by client for the picker.
  const groups = accounts.reduce<Record<string, ComposerAccount[]>>((g, a) => ((g[a.clientName] ??= []).push(a), g), {});

  return (
    <div className="grid gap-8 xl:grid-cols-[1fr_360px]">
      <form action={formAction} className="space-y-6">
        <input type="hidden" name="id" value={initial.id ?? ""} />
        <input type="hidden" name="aiGenerated" value={String(aiGenerated)} />
        <fieldset disabled={locked} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="accountId" className="label">
                Account
              </label>
              <select id="accountId" name="accountId" className="field" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {Object.entries(groups).map(([client, accs]) => (
                  <optgroup key={client} label={client}>
                    {accs.map((a) => (
                      <option key={a.id} value={a.id}>
                        @{a.handle}
                        {a.connected ? "" : " (not connected)"}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="scheduledAt" className="label">
                Publish at (UTC)
              </label>
              <input
                id="scheduledAt"
                name="scheduledAt"
                type="datetime-local"
                className="field tnum"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            {segments.map((seg, i) => {
              const len = weightedLength(seg);
              const over = len > MAX_LEN;
              return (
                <div key={i} className="relative rounded-[var(--radius-panel)] border border-line-soft bg-panel p-3 focus-within:border-line">
                  <div className="mb-1 flex items-center justify-between text-xs text-faint">
                    <label htmlFor={`seg-${i}`}>{segments.length > 1 ? (i === 0 ? "Opening post" : `Reply ${i}`) : "Post"}</label>
                    <span className={`tnum ${over ? "text-danger" : len > MAX_LEN - 20 ? "text-changes" : ""}`}>
                      {len}/{MAX_LEN}
                    </span>
                  </div>
                  <textarea
                    id={`seg-${i}`}
                    name="segment"
                    rows={i === 0 ? 5 : 3}
                    value={seg}
                    onChange={(e) => setSeg(i, e.target.value)}
                    className="w-full resize-y bg-transparent text-[15px] leading-relaxed text-ink placeholder:text-faint focus:outline-none"
                    placeholder={i === 0 ? "What does the client want to say?" : "Next part of the thread"}
                  />
                  {segments.length > 1 && (
                    <button type="button" onClick={() => removeSeg(i)} className="text-xs text-faint hover:text-danger">
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
            <button type="button" onClick={addSeg} className="btn btn-ghost px-0 text-sm">
              Add a reply to make a thread
            </button>
          </div>

          {shown.length > 0 && (
            <ul className="space-y-1.5" aria-live="polite">
              {shown.map((iss, k) => (
                <li
                  key={k}
                  className={`flex gap-2 text-sm ${iss.severity === "block" ? "text-danger" : iss.severity === "warn" ? "text-changes" : "text-muted"}`}
                >
                  <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                  <span>
                    {iss.segment !== undefined && segments.length > 1 ? `${iss.segment === 0 ? "Opening post" : `Reply ${iss.segment}`}: ` : ""}
                    {iss.message}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
            <button name="intent" value="submit" className="btn btn-primary" disabled={pending || blocked || !scheduledAt}>
              Send for approval
            </button>
            <button name="intent" value="draft" className="btn btn-quiet" disabled={pending || blocked}>
              Save draft
            </button>
            {state && <p className={`text-sm ${state.ok ? "text-ok" : "text-danger"}`}>{state.message}</p>}
          </div>
          <p className="text-xs text-faint">
            Editing an approved post sends it back to the client. Nothing publishes without their approval.
          </p>
        </fieldset>
      </form>

      <AiPanel
        accountId={accountId}
        aiConfigured={aiConfigured}
        disabled={locked}
        onUse={(d) => {
          setSegments(d);
          setAiGenerated(true);
        }}
      />
    </div>
  );
}

function AiPanel({
  accountId,
  aiConfigured,
  onUse,
  disabled,
}: {
  accountId: string;
  aiConfigured: boolean;
  onUse: (segments: string[]) => void;
  disabled?: boolean;
}) {
  const [brief, setBrief] = useState("");
  const [thread, setThread] = useState(false);
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<string[][]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accountId, brief, thread, count: 3 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Drafting failed");
      setDrafts(json.drafts);
      setNote(json.note ?? (json.model ? `Drafted with ${json.model}` : null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <aside className="h-fit rounded-[var(--radius-panel)] border border-line-soft bg-panel p-5">
      <h2 className="text-lg font-semibold">Draft in their voice</h2>
      <p className="mt-1 text-sm text-muted">
        Uses the client&apos;s voice profile. {aiConfigured ? "" : "Demo drafts until ANTHROPIC_API_KEY is set."} You edit, the client approves.
      </p>
      <label htmlFor="brief" className="label mt-4">
        Brief
      </label>
      <textarea
        id="brief"
        rows={3}
        className="field"
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
        placeholder="e.g. Why rate curves get steep above 80% utilisation"
      />
      <label className="mt-3 flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={thread} onChange={(e) => setThread(e.target.checked)} className="accent-[#ece3ff]" />
        Write as a thread
      </label>
      <button type="button" onClick={run} disabled={loading || disabled || !accountId} className="btn btn-quiet mt-4 w-full">
        {loading ? "Drafting…" : "Write 3 drafts"}
      </button>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      {note && <p className="mt-3 text-xs text-faint">{note}</p>}
      <ul className="mt-4 space-y-3">
        {drafts.map((d, i) => (
          <li key={i} className="rounded-lg border border-line-soft bg-night p-3">
            {d.map((s, j) => (
              <p key={j} className={`text-sm leading-snug ${j > 0 ? "mt-2 border-t border-line-soft pt-2 text-muted" : ""}`}>
                {s}
              </p>
            ))}
            <button type="button" onClick={() => onUse(d)} className="mt-2 text-xs font-medium text-ivory-dim hover:text-ivory">
              Use this draft
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
