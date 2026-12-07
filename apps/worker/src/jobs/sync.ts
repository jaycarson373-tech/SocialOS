import { cfg, log } from "../config.js";
import { db, must, type AccountRow, type Row } from "../db.js";
import { accessToken, limited, refresh, xFetch } from "../x.js";

async function connectedAccounts(): Promise<AccountRow[]> {
  return must(await db().from("accounts").select("*").eq("status", "connected").eq("is_demo", false)) as AccountRow[];
}

/** Refresh access tokens that expire in the next 15 minutes. */
export async function refreshTokens(): Promise<void> {
  const soon = new Date(Date.now() + 15 * 60_000).toISOString();
  const rows = must(
    await db().from("accounts").select("*").eq("status", "connected").eq("is_demo", false).lt("token_expires_at", soon),
  ) as AccountRow[];
  for (const acc of rows) {
    if (!acc.refresh_token_enc) continue;
    try {
      await refresh(acc);
    } catch (e) {
      log("token refresh error", { handle: acc.handle, error: (e as Error).message });
    }
  }
}

interface MentionsResponse {
  data?: { id: string; text: string; author_id: string; created_at: string; public_metrics?: { like_count: number; reply_count: number } }[];
  includes?: { users?: { id: string; username: string; name: string }[] };
  meta?: { newest_id?: string; result_count: number };
}

/** Read-only mention sync. Each post read is billed by X, so this runs slowly and only with consent. */
export async function syncMentions(): Promise<void> {
  if (!cfg.syncMentions) return;
  const cutoff = Date.now() - cfg.mentionsIntervalMin * 60_000;
  for (const acc of await connectedAccounts()) {
    if (!acc.consent?.read_mentions || !acc.x_user_id) continue;
    if (acc.last_mentions_sync_at && new Date(acc.last_mentions_sync_at).getTime() > cutoff) continue;
    if (limited(acc.id, "GET mentions")) continue;
    try {
      const token = await accessToken(acc);
      const q = new URLSearchParams({
        max_results: acc.mentions_since_id ? "50" : "20",
        "tweet.fields": "created_at,public_metrics,author_id",
        expansions: "author_id",
        "user.fields": "username,name",
      });
      if (acc.mentions_since_id) q.set("since_id", acc.mentions_since_id);
      const res = await xFetch<MentionsResponse>(acc.id, "GET mentions", token, `/2/users/${acc.x_user_id}/mentions?${q}`);
      const users = new Map((res.includes?.users ?? []).map((u) => [u.id, u]));
      const rows = (res.data ?? []).map((t) => ({
        account_id: acc.id,
        x_post_id: t.id,
        author_handle: users.get(t.author_id)?.username ?? t.author_id,
        author_name: users.get(t.author_id)?.name ?? null,
        text: t.text,
        created_at: t.created_at,
        like_count: t.public_metrics?.like_count ?? 0,
        reply_count: t.public_metrics?.reply_count ?? 0,
      }));
      if (rows.length) must(await db().from("mentions").upsert(rows, { onConflict: "account_id,x_post_id", ignoreDuplicates: true }));
      must(
        await db()
          .from("accounts")
          .update({ last_mentions_sync_at: new Date().toISOString(), mentions_since_id: res.meta?.newest_id ?? acc.mentions_since_id })
          .eq("id", acc.id),
      );
      log("mentions synced", { handle: acc.handle, count: rows.length });
    } catch (e) {
      log("mentions sync error", { handle: acc.handle, error: (e as Error).message });
    }
  }
}

interface UserResponse {
  data: { public_metrics: { followers_count: number } };
}
interface TweetsResponse {
  data?: { public_metrics: { impression_count?: number; like_count: number; reply_count: number; retweet_count: number; quote_count: number } }[];
}

/** Daily metrics: follower count plus totals for posts made yesterday (UTC). */
export async function syncMetrics(): Promise<void> {
  if (!cfg.syncMetrics) return;
  const cutoff = Date.now() - cfg.metricsIntervalHours * 3600e3;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const yesterday = new Date(today.getTime() - 864e5);
  for (const acc of await connectedAccounts()) {
    if (!acc.consent?.read_metrics || !acc.x_user_id) continue;
    if (acc.last_metrics_sync_at && new Date(acc.last_metrics_sync_at).getTime() > cutoff) continue;
    try {
      const token = await accessToken(acc);
      const me = await xFetch<UserResponse>(acc.id, "GET me", token, "/2/users/me?user.fields=public_metrics");
      const q = new URLSearchParams({
        start_time: yesterday.toISOString(),
        end_time: today.toISOString(),
        max_results: "100",
        "tweet.fields": "public_metrics",
        exclude: "replies,retweets",
      });
      const tw = await xFetch<TweetsResponse>(acc.id, "GET tweets", token, `/2/users/${acc.x_user_id}/tweets?${q}`);
      const list = tw.data ?? [];
      const sum = (f: (m: NonNullable<TweetsResponse["data"]>[number]["public_metrics"]) => number) =>
        list.reduce((a, t) => a + f(t.public_metrics), 0);
      const row: Row = {
        account_id: acc.id,
        day: yesterday.toISOString().slice(0, 10),
        followers: me.data.public_metrics.followers_count,
        posts: list.length,
        impressions: sum((m) => m.impression_count ?? 0),
        likes: sum((m) => m.like_count),
        replies: sum((m) => m.reply_count),
        reposts: sum((m) => m.retweet_count + m.quote_count),
      };
      must(await db().from("metrics_daily").upsert(row, { onConflict: "account_id,day" }));
      must(await db().from("accounts").update({ last_metrics_sync_at: new Date().toISOString() }).eq("id", acc.id));
      log("metrics synced", { handle: acc.handle, day: row.day });
    } catch (e) {
      log("metrics sync error", { handle: acc.handle, error: (e as Error).message });
    }
  }
}
