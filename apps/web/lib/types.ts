export type ClientStatus = "active" | "paused" | "offboarded";
export type AccountStatus = "pending" | "connected" | "paused" | "revoked" | "error";
export type PostStatus =
  | "draft"
  | "in_review"
  | "changes_requested"
  | "scheduled"
  | "publishing"
  | "published"
  | "failed";
export type ApprovalStatus = "none" | "pending" | "approved" | "changes_requested";
export type TaskKind = "reply" | "like" | "follow" | "repost" | "finish_thread" | "other";
export type TaskStatus = "open" | "done" | "skipped";

export interface Client {
  id: string;
  name: string;
  handleHint?: string | null;
  contactEmail?: string | null;
  color: string;
  plan: string;
  status: ClientStatus;
  notes?: string | null;
  createdAt: string;
}

export interface Consent {
  scheduledPosts?: boolean;
  readMentions?: boolean;
  readMetrics?: boolean;
  recordedAt?: string;
  recordedBy?: string;
  note?: string;
}

export interface Account {
  id: string;
  clientId: string;
  xUserId?: string | null;
  handle: string;
  displayName?: string | null;
  status: AccountStatus;
  hasToken: boolean;
  tokenExpiresAt?: string | null;
  scopes: string[];
  consent: Consent;
  lastMentionsSyncAt?: string | null;
  lastMetricsSyncAt?: string | null;
  isDemo: boolean;
  createdAt: string;
}

export interface VoiceProfile {
  clientId: string;
  tone: string;
  topics: string[];
  bannedWords: string[];
  samplePosts: string[];
  notes: string;
  updatedAt: string;
}

export interface Post {
  id: string;
  clientId: string;
  accountId: string;
  segments: string[];
  status: PostStatus;
  approvalStatus: ApprovalStatus;
  approvalNote?: string | null;
  approvedAt?: string | null;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  xPostIds: string[];
  error?: string | null;
  version: number;
  aiGenerated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalDecision {
  postId: string;
  decision: "approved" | "changes_requested";
  note?: string;
  at: string;
}

export interface Approval {
  id: string;
  clientId: string;
  tokenHash: string;
  postIds: string[];
  method: "link" | "operator_recorded";
  status: "open" | "closed" | "expired";
  decisions: ApprovalDecision[];
  createdAt: string;
  expiresAt: string;
}

export interface Mention {
  id: string;
  accountId: string;
  xPostId: string;
  authorHandle: string;
  authorName?: string | null;
  text: string;
  createdAt: string;
  likeCount: number;
  replyCount: number;
  isRead: boolean;
}

export interface MetricsDay {
  accountId: string;
  day: string; // YYYY-MM-DD
  followers: number;
  posts: number;
  impressions: number;
  likes: number;
  replies: number;
  reposts: number;
}

export interface ManualTask {
  id: string;
  accountId: string;
  kind: TaskKind;
  title: string;
  url: string;
  source: string;
  status: TaskStatus;
  dueAt?: string | null;
  createdAt: string;
  doneAt?: string | null;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  accountId?: string | null;
  postId?: string | null;
  idempotencyKey?: string | null;
  detail: Record<string, unknown>;
}
