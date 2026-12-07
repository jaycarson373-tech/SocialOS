import "server-only";
import { randomUUID } from "node:crypto";
import { sha256 } from "@/lib/crypto";
import type { Store, PostQuery } from "./store";
import { buildDemoData, DEMO_APPROVAL_TOKEN, type DemoData } from "./demo-seed";
import type { Account, Post } from "@/lib/types";

/**
 * In-memory store used when no database is configured. State lives on
 * globalThis so it survives hot reloads in dev. On serverless hosts each
 * instance has its own copy, so demo edits may reset — that is expected.
 */
const g = globalThis as unknown as { __sosDemo?: DemoData };

function data(): DemoData {
  if (!g.__sosDemo) {
    const d = buildDemoData();
    const theoPending = d.posts.filter((p) => p.clientId === "c-theo" && p.status === "in_review").map((p) => p.id);
    d.approvals.push({
      id: "ap-demo-theo",
      clientId: "c-theo",
      tokenHash: sha256(DEMO_APPROVAL_TOKEN),
      postIds: theoPending,
      method: "link",
      status: "open",
      decisions: [],
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 14 * 864e5).toISOString(),
    });
    g.__sosDemo = d;
  }
  return g.__sosDemo;
}

const now = () => new Date().toISOString();
const byTime = (a: Post, b: Post) => (a.scheduledAt ?? a.createdAt).localeCompare(b.scheduledAt ?? b.createdAt);

export function getDemoStore(): Store {
  return {
    kind: "demo",
    async listClients() {
      return [...data().clients].sort((a, b) => a.name.localeCompare(b.name));
    },
    async getClient(id) {
      return data().clients.find((c) => c.id === id) ?? null;
    },
    async createClient(input) {
      const c = { id: randomUUID(), status: "active" as const, createdAt: now(), ...input };
      data().clients.push(c);
      data().voices.push({ clientId: c.id, tone: "", topics: [], bannedWords: [], samplePosts: [], notes: "", updatedAt: now() });
      return c;
    },
    async updateClient(id, patch) {
      const c = data().clients.find((x) => x.id === id);
      if (c) Object.assign(c, patch);
    },

    async listAccounts(clientId) {
      return data().accounts.filter((a) => !clientId || a.clientId === clientId);
    },
    async getAccount(id) {
      return data().accounts.find((a) => a.id === id) ?? null;
    },
    async createAccount({ clientId, handle, displayName }) {
      const a: Account = {
        id: randomUUID(),
        clientId,
        handle: handle.replace(/^@/, ""),
        displayName: displayName ?? null,
        status: "pending",
        hasToken: false,
        scopes: [],
        consent: {},
        isDemo: true,
        createdAt: now(),
      };
      data().accounts.push(a);
      return a;
    },
    async updateAccount(id, patch) {
      const a = data().accounts.find((x) => x.id === id);
      if (a) Object.assign(a, patch);
    },
    async saveConnection(id, c) {
      const a = data().accounts.find((x) => x.id === id);
      if (!a) return;
      Object.assign(a, {
        xUserId: c.xUserId,
        handle: c.handle,
        displayName: c.displayName ?? a.displayName,
        status: "connected",
        hasToken: true,
        tokenExpiresAt: c.expiresAt,
        scopes: c.scopes,
      });
    },

    async getVoice(clientId) {
      return data().voices.find((v) => v.clientId === clientId) ?? null;
    },
    async saveVoice(v) {
      const list = data().voices;
      const i = list.findIndex((x) => x.clientId === v.clientId);
      const next = { ...v, updatedAt: now() };
      if (i >= 0) list[i] = next;
      else list.push(next);
    },

    async listPosts(q: PostQuery = {}) {
      return data()
        .posts.filter((p) => {
          if (q.clientId && p.clientId !== q.clientId) return false;
          if (q.accountId && p.accountId !== q.accountId) return false;
          if (q.statuses && !q.statuses.includes(p.status)) return false;
          const t = p.scheduledAt ?? p.createdAt;
          if (q.from && t < q.from) return false;
          if (q.to && t >= q.to) return false;
          return true;
        })
        .sort(byTime);
    },
    async getPost(id) {
      return data().posts.find((p) => p.id === id) ?? null;
    },
    async createPost(input) {
      const p: Post = {
        id: randomUUID(),
        status: "draft",
        approvalStatus: "none",
        xPostIds: [],
        version: 1,
        createdAt: now(),
        updatedAt: now(),
        ...input,
      };
      data().posts.push(p);
      return p;
    },
    async updatePost(id, patch) {
      const p = data().posts.find((x) => x.id === id);
      if (p) Object.assign(p, patch, { updatedAt: now() });
    },

    async createApproval(input) {
      const a = {
        id: randomUUID(),
        status: "open" as const,
        decisions: [],
        createdAt: now(),
        expiresAt: new Date(Date.now() + 14 * 864e5).toISOString(),
        ...input,
      };
      data().approvals.push(a);
      return a;
    },
    async getApprovalByHash(hash) {
      return data().approvals.find((a) => a.tokenHash === hash) ?? null;
    },
    async listApprovals(clientId) {
      return data().approvals.filter((a) => a.clientId === clientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async addDecision(approvalId, d) {
      const a = data().approvals.find((x) => x.id === approvalId);
      if (!a) return;
      a.decisions = [...a.decisions.filter((x) => x.postId !== d.postId), d];
    },

    async listMentions(q = {}) {
      return data()
        .mentions.filter((m) => !q.accountId || m.accountId === q.accountId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, q.limit ?? 200);
    },
    async markMentionRead(id, read) {
      const m = data().mentions.find((x) => x.id === id);
      if (m) m.isRead = read;
    },

    async listMetrics(accountIds, fromDay, toDay) {
      return data().metrics.filter((m) => accountIds.includes(m.accountId) && m.day >= fromDay && m.day <= toDay);
    },

    async listTasks(q = {}) {
      return data()
        .tasks.filter((t) => (!q.status || t.status === q.status) && (!q.accountId || t.accountId === q.accountId))
        .sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"));
    },
    async createTask(input) {
      const t = { id: randomUUID(), status: "open" as const, createdAt: now(), ...input };
      data().tasks.push(t);
      return t;
    },
    async updateTask(id, patch) {
      const t = data().tasks.find((x) => x.id === id);
      if (t) Object.assign(t, patch);
    },

    async audit(e) {
      data().audit.push({ id: randomUUID(), at: now(), ...e });
    },
    async listAudit(limit = 50) {
      return [...data().audit].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
    },
  };
}
