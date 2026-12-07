"use client";

import { useActionState } from "react";
import { createTaskAction, type TaskResult } from "@/app/actions";

export function TaskForm({ accounts }: { accounts: { id: string; label: string; group: string }[] }) {
  const [state, action, pending] = useActionState<TaskResult | null, FormData>(createTaskAction, null);
  const groups = accounts.reduce<Record<string, typeof accounts>>((g, a) => ((g[a.group] ??= []).push(a), g), {});
  return (
    <form action={action} className="panel space-y-4 p-5">
      <h2 className="text-lg font-semibold">Add a task</h2>
      <div>
        <label htmlFor="t-account" className="label">
          From account
        </label>
        <select id="t-account" name="accountId" className="field" required>
          {Object.entries(groups).map(([g, list]) => (
            <optgroup key={g} label={g}>
              {list.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="t-kind" className="label">
          Action
        </label>
        <select id="t-kind" name="kind" className="field" defaultValue="reply">
          <option value="reply">Reply</option>
          <option value="like">Like</option>
          <option value="follow">Follow</option>
          <option value="repost">Repost</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div>
        <label htmlFor="t-target" className="label">
          Post link or @handle
        </label>
        <input id="t-target" name="target" className="field" required placeholder="https://x.com/someone/status/123…" />
      </div>
      <div>
        <label htmlFor="t-title" className="label">
          Note
        </label>
        <input id="t-title" name="title" className="field" placeholder="Why, e.g. client asked after the podcast" />
      </div>
      <div>
        <label htmlFor="t-due" className="label">
          Due (UTC, optional)
        </label>
        <input id="t-due" name="dueAt" type="datetime-local" className="field" />
      </div>
      <button className="btn btn-primary w-full" disabled={pending}>
        Add to queue
      </button>
      {state && <p className={`text-sm ${state.ok ? "text-ok" : "text-danger"}`}>{state.message}</p>}
      <p className="text-xs text-faint">Engagement between accounts you manage is refused: that would be coordinated boosting.</p>
    </form>
  );
}
