"use client";

import { useActionState, useState } from "react";
import { createApprovalLinkAction, type LinkResult } from "@/app/actions";

export function ApprovalLink({ clientId, pending }: { clientId: string; pending: number }) {
  const [state, action, busy] = useActionState<LinkResult | null, FormData>(createApprovalLinkAction, null);
  const [copied, setCopied] = useState(false);
  const full = state?.url ? (state.url.startsWith("http") ? state.url : `${typeof window !== "undefined" ? window.location.origin : ""}${state.url}`) : "";

  return (
    <div>
      <form action={action} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="clientId" value={clientId} />
        <button className="btn btn-primary" disabled={busy || pending === 0}>
          Create approval link
        </button>
        <span className="text-sm text-muted">
          {pending === 0 ? "No posts are waiting for approval." : `${pending} post${pending === 1 ? "" : "s"} waiting for this client.`}
        </span>
      </form>
      {state && !state.ok && <p className="mt-3 text-sm text-danger">{state.message}</p>}
      {state?.ok && full && (
        <div className="mt-4 rounded-lg border border-line bg-night p-3">
          <p className="mb-2 text-sm text-muted">{state.message} Send it to the client privately. Anyone with the link can approve these posts.</p>
          <div className="flex gap-2">
            <input readOnly value={full} className="field tnum text-xs" onFocus={(e) => e.currentTarget.select()} aria-label="Approval link" />
            <button
              type="button"
              className="btn btn-quiet shrink-0"
              onClick={async () => {
                await navigator.clipboard.writeText(full);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
