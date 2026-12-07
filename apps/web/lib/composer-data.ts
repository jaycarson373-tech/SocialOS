import "server-only";
import { getStore } from "@/lib/data/store";
import type { ComposerAccount } from "@/components/Composer";

/** Data the composer needs: accounts, banned words, and recent posts for the duplicate guard. */
export async function composerData() {
  const store = await getStore();
  const [clients, accounts, recent] = await Promise.all([
    store.listClients(),
    store.listAccounts(),
    store.listPosts({
      from: new Date(Date.now() - 30 * 864e5).toISOString(),
      statuses: ["in_review", "scheduled", "publishing", "published", "changes_requested"],
    }),
  ]);
  const cMap = new Map(clients.map((c) => [c.id, c]));
  const active = accounts.filter((a) => a.status !== "revoked" && cMap.get(a.clientId)?.status !== "offboarded");
  const composerAccounts: ComposerAccount[] = active
    .map((a) => ({
      id: a.id,
      handle: a.handle,
      clientId: a.clientId,
      clientName: cMap.get(a.clientId)?.name ?? "Unknown client",
      connected: a.status === "connected",
    }))
    .sort((x, y) => x.clientName.localeCompare(y.clientName) || x.handle.localeCompare(y.handle));
  const voices = await Promise.all(clients.map((c) => store.getVoice(c.id)));
  const bannedByClient: Record<string, string[]> = {};
  for (const v of voices) if (v) bannedByClient[v.clientId] = v.bannedWords;
  const hMap = new Map(accounts.map((a) => [a.id, a.handle]));
  const otherPosts = recent.map((p) => ({ accountId: p.accountId, handle: hMap.get(p.accountId) ?? "unknown", text: p.segments[0] ?? "", postId: p.id }));
  return { composerAccounts, bannedByClient, otherPosts, clients, accounts };
}
