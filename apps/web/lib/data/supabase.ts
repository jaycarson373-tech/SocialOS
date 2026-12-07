import "server-only";
import { createClient as createSb, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Store, PostQuery } from "./store";
import type {
  Account,
  Approval,
  AuditEntry,
  Client,
  ManualTask,
  Mention,
  MetricsDay,
  Post,
  VoiceProfile,
} from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

// Columns selected for accounts. The ciphertext column is aliased to has_token
// only to derive a boolean; it is never decrypted here and never leaves the server.
// Only the OAuth callback writes tokens and only the worker decrypts them.
const ACCOUNT_COLS =
  "id,client_id,x_user_id,handle,display_name,status,token_expires_at,scopes,consent,last_mentions_sync_at,last_metrics_sync_at,is_demo,created_at,has_token:access_token_enc";

const toClient = (r: Row): Client => ({
  id: r.id,
  name: r.name,
  handleHint: r.handle_hint,
  contactEmail: r.contact_email,
  color: r.color,
  plan: r.plan,
  status: r.status,
  notes: r.notes,
  createdAt: r.created_at,
});
const toAccount = (r: Row): Account => ({
  id: r.id,
  clientId: r.client_id,
  xUserId: r.x_user_id,
  handle: r.handle,
  displayName: r.display_name,
  status: r.status,
  hasToken: Boolean(r.has_token),
  tokenExpiresAt: r.token_expires_at,
  scopes: r.scopes ?? [],
  consent: {
    scheduledPosts: r.consent?.scheduled_posts,
    readMentions: r.consent?.read_mentions,
    readMetrics: r.consent?.read_metrics,
    recordedAt: r.consent?.recorded_at,
    recordedBy: r.consent?.recorded_by,
    note: r.consent?.note,
  },
  lastMentionsSyncAt: r.last_mentions_sync_at,
  lastMetricsSyncAt: r.last_metrics_sync_at,
  isDemo: r.is_demo,
  createdAt: r.created_at,
});
const toVoice = (r: Row): VoiceProfile => ({
  clientId: r.client_id,
  tone: r.tone,
  topics: r.topics ?? [],
  bannedWords: r.banned_words ?? [],
  samplePosts: r.sample_posts ?? [],
  notes: r.notes ?? "",
  updatedAt: r.updated_at,
});
const toPost = (r: Row): Post => ({
  id: r.id,
  clientId: r.client_id,
  accountId: r.account_id,
  segments: r.segments ?? [],
  status: r.status,
  approvalStatus: r.approval_status,
  approvalNote: r.approval_note,
  approvedAt: r.approved_at,
  scheduledAt: r.scheduled_at,
  publishedAt: r.published_at,
  xPostIds: r.x_post_ids ?? [],
  error: r.error,
  version: r.version,
  aiGenerated: r.ai_generated,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
const toApproval = (r: Row): Approval => ({
  id: r.id,
  clientId: r.client_id,
  tokenHash: r.token_hash,
  postIds: r.post_ids ?? [],
  method: r.method,
  status: r.status,
  decisions: (r.decisions ?? []).map((d: Row) => ({ postId: d.post_id, decision: d.decision, note: d.note, at: d.at })),
  createdAt: r.created_at,
  expiresAt: r.expires_at,
});
const toMention = (r: Row): Mention => ({
  id: r.id,
  accountId: r.account_id,
  xPostId: r.x_post_id,
  authorHandle: r.author_handle,
  authorName: r.author_name,
  text: r.text,
  createdAt: r.created_at,
  likeCount: r.like_count,
  replyCount: r.reply_count,
  isRead: r.is_read,
});
const toMetric = (r: Row): MetricsDay => ({
  accountId: r.account_id,
  day: r.day,
  followers: r.followers,
  posts: r.posts,
  impressions: r.impressions,
  likes: r.likes,
  replies: r.replies,
  reposts: r.reposts,
});
const toTask = (r: Row): ManualTask => ({
  id: r.id,
  accountId: r.account_id,
  kind: r.kind,
  title: r.title,
  url: r.url,
  source: r.source,
  status: r.status,
  dueAt: r.due_at,
  createdAt: r.created_at,
  doneAt: r.done_at,
});
const toAudit = (r: Row): AuditEntry => ({
  id: String(r.id),
  at: r.at,
  actor: r.actor,
  action: r.action,
  accountId: r.account_id,
  postId: r.post_id,
  idempotencyKey: r.idempotency_key,
  detail: r.detail ?? {},
});

// Without generated DB types, rows are untyped; mappers above give them shape.
function must(res: { data: unknown; error: { message: string } | null }): any {
  if (res.error) throw new Error(`Database error: ${res.error.message}`);
  return res.data;
}

const postPatchToRow = (p: Partial<Post>): Row => {
  const m: Row = {};
  const map: Record<string, string> = {
    segments: "segments",
    status: "status",
    approvalStatus: "approval_status",
    approvalNote: "approval_note",
    approvedAt: "approved_at",
    scheduledAt: "scheduled_at",
    publishedAt: "published_at",
    xPostIds: "x_post_ids",
    error: "error",
    version: "version",
    aiGenerated: "ai_generated",
    accountId: "account_id",
  };
  for (const [k, v] of Object.entries(p)) if (map[k]) m[map[k]] = v;
  return m;
};

export function createSupabaseStore(): Store {
  const sb: SupabaseClient = createSb(env.supabaseUrl!, env.supabaseServiceKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    kind: "supabase",
    async listClients() {
      return must(await sb.from("clients").select("*").order("name")).map(toClient);
    },
    async getClient(id) {
      const r = must(await sb.from("clients").select("*").eq("id", id).maybeSingle());
      return r ? toClient(r) : null;
    },
    async createClient(i) {
      const r = must(
        await sb
          .from("clients")
          .insert({ name: i.name, handle_hint: i.handleHint, contact_email: i.contactEmail, color: i.color, plan: i.plan, notes: i.notes })
          .select("*")
          .single(),
      );
      must(await sb.from("voice_profiles").insert({ client_id: r.id }));
      return toClient(r);
    },
    async updateClient(id, p) {
      const row: Row = {};
      if (p.name !== undefined) row.name = p.name;
      if (p.handleHint !== undefined) row.handle_hint = p.handleHint;
      if (p.contactEmail !== undefined) row.contact_email = p.contactEmail;
      if (p.color !== undefined) row.color = p.color;
      if (p.plan !== undefined) row.plan = p.plan;
      if (p.status !== undefined) row.status = p.status;
      if (p.notes !== undefined) row.notes = p.notes;
      must(await sb.from("clients").update(row).eq("id", id));
    },

    async listAccounts(clientId) {
      let q = sb.from("accounts").select(ACCOUNT_COLS).order("handle");
      if (clientId) q = q.eq("client_id", clientId);
      return (must(await q) as Row[]).map(toAccount);
    },
    async getAccount(id) {
      const r = must(await sb.from("accounts").select(ACCOUNT_COLS).eq("id", id).maybeSingle());
      return r ? toAccount(r as Row) : null;
    },
    async createAccount({ clientId, handle, displayName }) {
      const r = must(
        await sb
          .from("accounts")
          .insert({ client_id: clientId, handle: handle.replace(/^@/, ""), display_name: displayName })
          .select(ACCOUNT_COLS)
          .single(),
      );
      return toAccount(r as Row);
    },
    async updateAccount(id, p) {
      const row: Row = {};
      if (p.status) row.status = p.status;
      if (p.handle) row.handle = p.handle;
      if (p.displayName !== undefined) row.display_name = p.displayName;
      if (p.consent) {
        row.consent = {
          scheduled_posts: p.consent.scheduledPosts,
          read_mentions: p.consent.readMentions,
          read_metrics: p.consent.readMetrics,
          recorded_at: p.consent.recordedAt,
          recorded_by: p.consent.recordedBy,
          note: p.consent.note,
        };
      }
      must(await sb.from("accounts").update(row).eq("id", id));
    },
    async saveConnection(id, c) {
      must(
        await sb
          .from("accounts")
          .update({
            x_user_id: c.xUserId,
            handle: c.handle,
            display_name: c.displayName,
            access_token_enc: c.accessTokenEnc,
            refresh_token_enc: c.refreshTokenEnc ?? null,
            token_expires_at: c.expiresAt,
            scopes: c.scopes,
            status: "connected",
            is_demo: false,
          })
          .eq("id", id),
      );
    },

    async getVoice(clientId) {
      const r = must(await sb.from("voice_profiles").select("*").eq("client_id", clientId).maybeSingle());
      return r ? toVoice(r) : null;
    },
    async saveVoice(v) {
      must(
        await sb.from("voice_profiles").upsert({
          client_id: v.clientId,
          tone: v.tone,
          topics: v.topics,
          banned_words: v.bannedWords,
          sample_posts: v.samplePosts,
          notes: v.notes,
          updated_at: new Date().toISOString(),
        }),
      );
    },

    async listPosts(q: PostQuery = {}) {
      let s = sb.from("posts").select("*").order("scheduled_at", { ascending: true, nullsFirst: false }).limit(2000);
      if (q.clientId) s = s.eq("client_id", q.clientId);
      if (q.accountId) s = s.eq("account_id", q.accountId);
      if (q.statuses) s = s.in("status", q.statuses);
      if (q.from) s = s.gte("scheduled_at", q.from);
      if (q.to) s = s.lt("scheduled_at", q.to);
      return must(await s).map(toPost);
    },
    async getPost(id) {
      const r = must(await sb.from("posts").select("*").eq("id", id).maybeSingle());
      return r ? toPost(r) : null;
    },
    async createPost(i) {
      const r = must(
        await sb
          .from("posts")
          .insert({
            client_id: i.clientId,
            account_id: i.accountId,
            segments: i.segments,
            scheduled_at: i.scheduledAt,
            ai_generated: i.aiGenerated,
          })
          .select("*")
          .single(),
      );
      return toPost(r);
    },
    async updatePost(id, p) {
      must(await sb.from("posts").update({ ...postPatchToRow(p), updated_at: new Date().toISOString() }).eq("id", id));
    },

    async createApproval(i) {
      const r = must(
        await sb
          .from("approvals")
          .insert({ client_id: i.clientId, post_ids: i.postIds, token_hash: i.tokenHash, method: i.method })
          .select("*")
          .single(),
      );
      return toApproval(r);
    },
    async getApprovalByHash(hash) {
      const r = must(await sb.from("approvals").select("*").eq("token_hash", hash).maybeSingle());
      return r ? toApproval(r) : null;
    },
    async listApprovals(clientId) {
      return must(await sb.from("approvals").select("*").eq("client_id", clientId).order("created_at", { ascending: false }).limit(20)).map(
        toApproval,
      );
    },
    async addDecision(approvalId, d) {
      const r = must(await sb.from("approvals").select("decisions").eq("id", approvalId).single()) as Row;
      const list = ((r.decisions ?? []) as Row[]).filter((x) => x.post_id !== d.postId);
      list.push({ post_id: d.postId, decision: d.decision, note: d.note, at: d.at });
      must(await sb.from("approvals").update({ decisions: list }).eq("id", approvalId));
    },

    async listMentions(q = {}) {
      let s = sb.from("mentions").select("*").order("created_at", { ascending: false }).limit(q.limit ?? 200);
      if (q.accountId) s = s.eq("account_id", q.accountId);
      return must(await s).map(toMention);
    },
    async markMentionRead(id, read) {
      must(await sb.from("mentions").update({ is_read: read }).eq("id", id));
    },

    async listMetrics(accountIds, fromDay, toDay) {
      if (accountIds.length === 0) return [];
      return must(
        await sb.from("metrics_daily").select("*").in("account_id", accountIds).gte("day", fromDay).lte("day", toDay).order("day"),
      ).map(toMetric);
    },

    async listTasks(q = {}) {
      let s = sb.from("manual_tasks").select("*").order("due_at", { ascending: true, nullsFirst: false }).limit(500);
      if (q.status) s = s.eq("status", q.status);
      if (q.accountId) s = s.eq("account_id", q.accountId);
      return must(await s).map(toTask);
    },
    async createTask(i) {
      const r = must(
        await sb
          .from("manual_tasks")
          .insert({ account_id: i.accountId, kind: i.kind, title: i.title, url: i.url, source: i.source, due_at: i.dueAt })
          .select("*")
          .single(),
      );
      return toTask(r);
    },
    async updateTask(id, p) {
      must(await sb.from("manual_tasks").update({ status: p.status, done_at: p.doneAt }).eq("id", id));
    },

    async audit(e) {
      must(
        await sb.from("audit_log").insert({
          actor: e.actor,
          action: e.action,
          account_id: e.accountId,
          post_id: e.postId,
          idempotency_key: e.idempotencyKey,
          detail: e.detail,
        }),
      );
    },
    async listAudit(limit = 50) {
      return must(await sb.from("audit_log").select("*").order("at", { ascending: false }).limit(limit)).map(toAudit);
    },
  };
}
