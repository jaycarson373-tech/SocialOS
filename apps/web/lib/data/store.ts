import "server-only";
import { config } from "@/lib/env";
import type {
  Account,
  Approval,
  ApprovalDecision,
  AuditEntry,
  Client,
  ManualTask,
  Mention,
  MetricsDay,
  Post,
  PostStatus,
  VoiceProfile,
} from "@/lib/types";

export interface PostQuery {
  from?: string;
  to?: string;
  clientId?: string;
  accountId?: string;
  statuses?: PostStatus[];
}

export interface Store {
  readonly kind: "demo" | "supabase";
  listClients(): Promise<Client[]>;
  getClient(id: string): Promise<Client | null>;
  createClient(input: Pick<Client, "name" | "handleHint" | "contactEmail" | "color" | "plan" | "notes">): Promise<Client>;
  updateClient(id: string, patch: Partial<Client>): Promise<void>;

  listAccounts(clientId?: string): Promise<Account[]>;
  getAccount(id: string): Promise<Account | null>;
  createAccount(input: { clientId: string; handle: string; displayName?: string }): Promise<Account>;
  updateAccount(id: string, patch: Partial<Pick<Account, "status" | "consent" | "displayName" | "handle">>): Promise<void>;
  /** Persist an OAuth connection. Tokens arrive already encrypted. */
  saveConnection(
    id: string,
    c: {
      xUserId: string;
      handle: string;
      displayName?: string;
      accessTokenEnc: string;
      refreshTokenEnc?: string;
      expiresAt: string;
      scopes: string[];
    },
  ): Promise<void>;

  getVoice(clientId: string): Promise<VoiceProfile | null>;
  saveVoice(v: Omit<VoiceProfile, "updatedAt">): Promise<void>;

  listPosts(q?: PostQuery): Promise<Post[]>;
  getPost(id: string): Promise<Post | null>;
  createPost(input: Pick<Post, "clientId" | "accountId" | "segments" | "scheduledAt" | "aiGenerated">): Promise<Post>;
  updatePost(id: string, patch: Partial<Omit<Post, "id" | "createdAt">>): Promise<void>;

  createApproval(input: Pick<Approval, "clientId" | "postIds" | "tokenHash" | "method">): Promise<Approval>;
  getApprovalByHash(hash: string): Promise<Approval | null>;
  listApprovals(clientId: string): Promise<Approval[]>;
  addDecision(approvalId: string, d: ApprovalDecision): Promise<void>;

  listMentions(q?: { accountId?: string; limit?: number }): Promise<Mention[]>;
  markMentionRead(id: string, read: boolean): Promise<void>;

  listMetrics(accountIds: string[], fromDay: string, toDay: string): Promise<MetricsDay[]>;

  listTasks(q?: { status?: ManualTask["status"]; accountId?: string }): Promise<ManualTask[]>;
  createTask(input: Pick<ManualTask, "accountId" | "kind" | "title" | "url" | "source" | "dueAt">): Promise<ManualTask>;
  updateTask(id: string, patch: Partial<Pick<ManualTask, "status" | "doneAt">>): Promise<void>;

  audit(e: Omit<AuditEntry, "id" | "at">): Promise<void>;
  listAudit(limit?: number): Promise<AuditEntry[]>;
}

let cached: Store | null = null;

export async function getStore(): Promise<Store> {
  if (cached) return cached;
  if (config.useSupabase) {
    const { createSupabaseStore } = await import("./supabase");
    cached = createSupabaseStore();
  } else {
    const { getDemoStore } = await import("./demo");
    cached = getDemoStore();
  }
  return cached;
}
