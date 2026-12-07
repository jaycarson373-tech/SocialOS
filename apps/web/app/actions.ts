"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getStore } from "@/lib/data/store";
import { currentOperator } from "@/lib/auth";
import { config, env } from "@/lib/env";
import { checkPost, hasBlockers } from "@/lib/compose";
import { randomToken, sha256 } from "@/lib/crypto";
import { extractHandle, intentUrl, statusAuthor } from "@/lib/manual";
import { nextClientColor } from "@/lib/palette";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import type { Post, TaskKind } from "@/lib/types";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const list = (v: string) =>
  v
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);

// ------------------------------------------------------------------ clients
export async function createClientAction(form: FormData) {
  await currentOperator();
  const store = await getStore();
  const name = s(form, "name");
  if (!name) throw new Error("Client name is required");
  const used = (await store.listClients()).map((c) => c.color);
  const c = await store.createClient({
    name,
    handleHint: s(form, "handleHint") || null,
    contactEmail: s(form, "contactEmail") || null,
    plan: s(form, "plan") || "core",
    notes: s(form, "notes") || null,
    color: nextClientColor(used),
  });
  revalidatePath("/clients");
  redirect(`/clients/${c.id}`);
}

export async function updateClientAction(form: FormData) {
  await currentOperator();
  const id = s(form, "id");
  const store = await getStore();
  await store.updateClient(id, {
    name: s(form, "name"),
    contactEmail: s(form, "contactEmail") || null,
    plan: s(form, "plan"),
    status: s(form, "status") as "active" | "paused" | "offboarded",
    notes: s(form, "notes") || null,
  });
  revalidatePath(`/clients/${id}`);
}

export async function saveVoiceAction(form: FormData) {
  await currentOperator();
  const clientId = s(form, "clientId");
  const store = await getStore();
  await store.saveVoice({
    clientId,
    tone: s(form, "tone"),
    topics: list(s(form, "topics")),
    bannedWords: list(s(form, "bannedWords")),
    samplePosts: s(form, "samplePosts")
      .split(/\n{2,}|\n---\n/)
      .map((x) => x.trim())
      .filter(Boolean),
    notes: s(form, "notes"),
  });
  revalidatePath(`/clients/${clientId}`);
}

// ----------------------------------------------------------------- accounts
export async function addAccountAction(form: FormData) {
  await currentOperator();
  const clientId = s(form, "clientId");
  const handle = s(form, "handle").replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) throw new Error("Enter a valid X handle");
  const store = await getStore();
  const a = await store.createAccount({ clientId, handle, displayName: s(form, "displayName") || undefined });
  revalidatePath(`/clients/${clientId}`);
  redirect(`/accounts/${a.id}`);
}

export async function recordConsentAction(form: FormData) {
  const op = await currentOperator();
  const id = s(form, "accountId");
  const consent = {
    scheduledPosts: form.get("scheduledPosts") === "on",
    readMentions: form.get("readMentions") === "on",
    readMetrics: form.get("readMetrics") === "on",
    recordedAt: new Date().toISOString(),
    recordedBy: op,
    note: s(form, "note"),
  };
  const store = await getStore();
  await store.updateAccount(id, { consent });
  await store.audit({ actor: op, action: "consent_recorded", accountId: id, detail: consent });
  revalidatePath(`/accounts/${id}`);
}

export async function setAccountStatusAction(form: FormData) {
  const op = await currentOperator();
  const id = s(form, "accountId");
  const status = s(form, "status") as "paused" | "connected" | "revoked";
  const store = await getStore();
  await store.updateAccount(id, { status });
  await store.audit({ actor: op, action: `account_${status}`, accountId: id, detail: {} });
  revalidatePath(`/accounts/${id}`);
}

/** Demo-mode only: simulate a successful OAuth connection. */
export async function demoConnectAction(form: FormData) {
  const op = await currentOperator();
  if (config.xConfigured) throw new Error("Real X OAuth is configured; use Connect with X.");
  const id = s(form, "accountId");
  const store = await getStore();
  const a = await store.getAccount(id);
  if (!a) throw new Error("Account not found");
  if (!a.consent.scheduledPosts) throw new Error("Record the client's consent first.");
  await store.saveConnection(id, {
    xUserId: "demo-" + id.slice(0, 8),
    handle: a.handle,
    displayName: a.displayName ?? undefined,
    accessTokenEnc: "demo",
    expiresAt: new Date(Date.now() + 2 * 3600e3).toISOString(),
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
  });
  await store.audit({ actor: op, action: "demo_connect", accountId: id, detail: {} });
  revalidatePath(`/accounts/${id}`);
}

// -------------------------------------------------------------------- posts
async function duplicateContext(accountId: string, excludePostId?: string) {
  const store = await getStore();
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [posts, accounts] = await Promise.all([
    store.listPosts({ from: since, statuses: ["in_review", "scheduled", "publishing", "published", "changes_requested"] }),
    store.listAccounts(),
  ]);
  const handle = new Map(accounts.map((a) => [a.id, a.handle]));
  return posts
    .filter((p) => p.id !== excludePostId)
    .map((p) => ({ handle: handle.get(p.accountId) ?? "unknown", text: p.segments[0] ?? "", accountId: p.accountId }));
}

export type SaveResult = { ok: boolean; message: string; postId?: string };

export async function savePostAction(_prev: SaveResult | null, form: FormData): Promise<SaveResult> {
  const op = await currentOperator();
  const store = await getStore();
  const id = s(form, "id");
  const accountId = s(form, "accountId");
  const intent = s(form, "intent") as "draft" | "submit";
  const segments = form.getAll("segment").map((x) => String(x).trim()).filter(Boolean);
  const scheduledRaw = s(form, "scheduledAt");
  const scheduledAt = scheduledRaw ? new Date(scheduledRaw + (scheduledRaw.length === 16 ? ":00Z" : "")).toISOString() : null;
  const aiGenerated = form.get("aiGenerated") === "true";

  const account = await store.getAccount(accountId);
  if (!account) return { ok: false, message: "Pick an account." };
  const voice = await store.getVoice(account.clientId);
  const issues = checkPost(segments, {
    bannedWords: voice?.bannedWords,
    otherPosts: await duplicateContext(accountId, id || undefined),
  });
  if (hasBlockers(issues)) return { ok: false, message: issues.find((i) => i.severity === "block")!.message };
  if (intent === "submit" && !scheduledAt) return { ok: false, message: "Set a time before sending for approval." };
  if (intent === "submit" && scheduledAt && new Date(scheduledAt).getTime() < Date.now()) {
    return { ok: false, message: "That time is in the past. Pick a future time." };
  }

  let post: Post | null = id ? await store.getPost(id) : null;
  if (post && ["publishing", "published"].includes(post.status)) {
    return { ok: false, message: "Posted content can't be edited here." };
  }
  if (!post) {
    post = await store.createPost({ clientId: account.clientId, accountId, segments, scheduledAt, aiGenerated });
  } else {
    const changed = JSON.stringify(post.segments) !== JSON.stringify(segments) || post.accountId !== accountId;
    const timeChanged = post.scheduledAt !== scheduledAt;
    // Any edit to content or time after approval sends it back to the client.
    const reset = changed || timeChanged;
    await store.updatePost(post.id, {
      segments,
      accountId,
      scheduledAt,
      version: changed ? post.version + 1 : post.version,
      ...(reset ? { status: "draft", approvalStatus: "none", approvedAt: null } : {}),
    });
  }
  if (intent === "submit") {
    await store.updatePost(post.id, { status: "in_review", approvalStatus: "pending", approvalNote: null });
  }
  await store.audit({ actor: op, action: intent === "submit" ? "post_submitted" : "post_saved", postId: post.id, accountId, detail: {} });
  revalidatePath("/calendar");
  revalidatePath("/");
  return {
    ok: true,
    postId: post.id,
    message: intent === "submit" ? "Sent for approval. Create an approval link on the client page to share it." : "Draft saved.",
  };
}

export async function recordOfflineApprovalAction(form: FormData) {
  const op = await currentOperator();
  const store = await getStore();
  const postId = s(form, "postId");
  const note = s(form, "note");
  if (!note) throw new Error("Say how the client approved (e.g. 'Approved in Telegram, 6 Dec 14:02').");
  const post = await store.getPost(postId);
  if (!post || !post.scheduledAt) throw new Error("Post needs a scheduled time first.");
  const ap = await store.createApproval({
    clientId: post.clientId,
    postIds: [postId],
    tokenHash: sha256(randomToken()),
    method: "operator_recorded",
  });
  await store.addDecision(ap.id, { postId, decision: "approved", note, at: new Date().toISOString() });
  await store.updatePost(postId, {
    status: "scheduled",
    approvalStatus: "approved",
    approvedAt: new Date().toISOString(),
    approvalNote: note,
  });
  await store.audit({ actor: op, action: "approval_recorded_by_operator", postId, accountId: post.accountId, detail: { note } });
  revalidatePath(`/posts/${postId}`);
  revalidatePath("/calendar");
}

export async function backToDraftAction(form: FormData) {
  const op = await currentOperator();
  const store = await getStore();
  const postId = s(form, "postId");
  await store.updatePost(postId, { status: "draft", approvalStatus: "none", approvedAt: null });
  await store.audit({ actor: op, action: "post_unscheduled", postId, detail: {} });
  revalidatePath(`/posts/${postId}`);
  revalidatePath("/calendar");
}

// ---------------------------------------------------------------- approvals
export type LinkResult = { ok: boolean; message: string; url?: string };

export async function createApprovalLinkAction(_prev: LinkResult | null, form: FormData): Promise<LinkResult> {
  const op = await currentOperator();
  const store = await getStore();
  const clientId = s(form, "clientId");
  const pending = await store.listPosts({ clientId, statuses: ["in_review"] });
  if (pending.length === 0) return { ok: false, message: "No posts are waiting for this client. Send drafts for approval first." };
  const token = randomToken();
  await store.createApproval({ clientId, postIds: pending.map((p) => p.id), tokenHash: sha256(token), method: "link" });
  await store.audit({ actor: op, action: "approval_link_created", detail: { clientId, posts: pending.length } });
  revalidatePath(`/clients/${clientId}`);
  const base = env.appUrl ?? "";
  return { ok: true, message: `Link covers ${pending.length} post${pending.length === 1 ? "" : "s"}. It expires in 14 days.`, url: `${base}/approve/${token}` };
}

/** Called from the public approval page. Authorised by the token, not a session. */
export async function decideAction(form: FormData) {
  const token = s(form, "token");
  const postId = s(form, "postId");
  const decision = s(form, "decision") as "approved" | "changes_requested";
  const note = s(form, "note").slice(0, 1000);
  if (!["approved", "changes_requested"].includes(decision)) throw new Error("Invalid decision");
  const store = await getStore();
  const ap = await store.getApprovalByHash(sha256(token));
  if (!ap || ap.status !== "open" || new Date(ap.expiresAt).getTime() < Date.now()) throw new Error("This approval link has expired.");
  if (!ap.postIds.includes(postId)) throw new Error("This post is not part of this approval link.");
  const post = await store.getPost(postId);
  if (!post || post.status !== "in_review") throw new Error("This post is no longer waiting for approval.");
  const at = new Date().toISOString();
  await store.addDecision(ap.id, { postId, decision, note, at });
  if (decision === "approved") {
    await store.updatePost(postId, { status: "scheduled", approvalStatus: "approved", approvedAt: at, approvalNote: note || null });
  } else {
    await store.updatePost(postId, { status: "changes_requested", approvalStatus: "changes_requested", approvalNote: note || "Changes requested" });
  }
  await store.audit({ actor: `client:${ap.id}`, action: `client_${decision}`, postId, accountId: post.accountId, detail: { note } });
  revalidatePath(`/approve/${token}`);
}

// ------------------------------------------------------------- manual tasks
export type TaskResult = { ok: boolean; message: string };

export async function createTaskAction(_prev: TaskResult | null, form: FormData): Promise<TaskResult> {
  const op = await currentOperator();
  const store = await getStore();
  const accountId = s(form, "accountId");
  const kind = s(form, "kind") as TaskKind;
  const target = s(form, "target");
  const title = s(form, "title");
  if (!accountId || !kind || !target) return { ok: false, message: "Pick an account, an action and a link." };

  // Guard: no cross-boosting between managed accounts.
  const accounts = await store.listAccounts();
  const managed = new Set(accounts.map((a) => a.handle.toLowerCase()));
  const targetHandle = (kind === "follow" ? extractHandle(target) : statusAuthor(target))?.toLowerCase();
  if (targetHandle && managed.has(targetHandle) && ["like", "follow", "repost", "reply"].includes(kind)) {
    return {
      ok: false,
      message: `@${targetHandle} is an account you manage. Social OS doesn't queue engagement between managed accounts: that's coordinated boosting under X's rules.`,
    };
  }
  const acc = accounts.find((a) => a.id === accountId);
  await store.createTask({
    accountId,
    kind,
    title: title || `${kind[0].toUpperCase() + kind.slice(1)} from @${acc?.handle}`,
    url: intentUrl(kind, target),
    source: "operator",
    dueAt: s(form, "dueAt") ? new Date(s(form, "dueAt") + ":00Z").toISOString() : null,
  });
  await store.audit({ actor: op, action: "task_created", accountId, detail: { kind } });
  revalidatePath("/queue");
  return { ok: true, message: "Added to the queue." };
}

export async function setTaskStatusAction(form: FormData) {
  const op = await currentOperator();
  const store = await getStore();
  const id = s(form, "taskId");
  const status = s(form, "status") as "done" | "skipped" | "open";
  await store.updateTask(id, { status, doneAt: status === "open" ? null : new Date().toISOString() });
  await store.audit({ actor: op, action: `task_${status}`, detail: { taskId: id } });
  revalidatePath("/queue");
  revalidatePath("/");
}

// ----------------------------------------------------------------- mentions
export async function markMentionAction(form: FormData) {
  await currentOperator();
  const store = await getStore();
  await store.markMentionRead(s(form, "mentionId"), s(form, "read") === "true");
  revalidatePath("/inbox");
}

export async function mentionToTaskAction(form: FormData) {
  const op = await currentOperator();
  const store = await getStore();
  const id = s(form, "mentionId");
  const m = (await store.listMentions({ limit: 1000 })).find((x) => x.id === id);
  if (!m) throw new Error("Mention not found");
  const acc = await store.getAccount(m.accountId);
  await store.createTask({
    accountId: m.accountId,
    kind: "reply",
    title: `Reply to @${m.authorHandle} from @${acc?.handle}`,
    url: intentUrl("reply", m.xPostId),
    source: "mention",
    dueAt: new Date(Date.now() + 6 * 3600e3).toISOString(),
  });
  await store.markMentionRead(id, true);
  await store.audit({ actor: op, action: "task_created", accountId: m.accountId, detail: { kind: "reply", from: "mention" } });
  revalidatePath("/inbox");
  revalidatePath("/queue");
}

// --------------------------------------------------------------------- auth
export type LoginResult = { ok: boolean; message: string };

export async function loginAction(_prev: LoginResult | null, form: FormData): Promise<LoginResult> {
  const next = s(form, "next") || "/";
  let sub: string | null = null;

  if (config.supabaseAuth && s(form, "email")) {
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(env.supabaseUrl!, env.supabaseAnonKey!, { auth: { persistSession: false } });
    const { data, error } = await sb.auth.signInWithPassword({ email: s(form, "email"), password: s(form, "password") });
    if (error || !data.user?.email) return { ok: false, message: "Email or password is incorrect." };
    const email = data.user.email.toLowerCase();
    if (env.operatorEmails.length && !env.operatorEmails.includes(email)) {
      return { ok: false, message: "This account isn't on the operator list (OPERATOR_EMAILS)." };
    }
    sub = email;
  } else if (env.adminPassword) {
    const given = sha256(s(form, "password"));
    if (given !== sha256(env.adminPassword)) return { ok: false, message: "Password is incorrect." };
    sub = "admin";
  } else {
    return { ok: false, message: "No sign-in method is configured." };
  }

  const { value, maxAge } = await signSession(sub);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge });
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
