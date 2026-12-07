import { cfg, log } from "../config.js";
import { db, must, audit, createTask, type AccountRow, type Row } from "../db.js";
import { accessToken, xFetch, XError } from "../x.js";

/**
 * Publishes approved posts whose time has come.
 *
 * Safety model:
 *  - Only posts with status 'scheduled' AND approval_status 'approved' are considered
 *    (the schema also enforces this with a CHECK constraint).
 *  - The post is claimed with a conditional update (scheduled -> publishing, same version),
 *    so two workers can never publish the same post.
 *  - Before every X write, an audit row is inserted with a unique idempotency key
 *    post:<id>:v<version>:seg<n>. If the insert conflicts, a previous attempt exists whose
 *    outcome may be unknown, so we stop and ask a human instead of risking a double post.
 *  - The key is released only when X definitely refused the write (a 4xx reply).
 */
export async function publishDue(): Promise<void> {
  const now = new Date().toISOString();

  // Recover posts left in 'publishing' by a crash: their outcome is unknown, so a human checks.
  const stuck = must(
    await db()
      .from("posts")
      .select("*")
      .eq("status", "publishing")
      .lt("updated_at", new Date(Date.now() - 10 * 60_000).toISOString()),
  ) as Row[];
  for (const post of stuck) {
    const acc = must(await db().from("accounts").select("*").eq("id", post.account_id).single()) as AccountRow;
    await fail(post, acc, "Publishing was interrupted. Check X before retrying, to avoid a double post.", "other", post.x_post_ids ?? []);
  }

  const due = must(
    await db()
      .from("posts")
      .select("*")
      .eq("status", "scheduled")
      .eq("approval_status", "approved")
      .lte("scheduled_at", now)
      .order("scheduled_at")
      .limit(cfg.maxPostsPerTick),
  ) as Row[];
  if (due.length === 0) return;

  if (!cfg.postingEnabled) {
    log("posting disabled; holding due posts", { count: due.length });
    return;
  }

  for (const post of due) {
    try {
      await publishOne(post);
    } catch (e) {
      log("publish error", { post: post.id, error: (e as Error).message });
    }
  }
}

async function publishOne(post: Row): Promise<void> {
  const acc = must(await db().from("accounts").select("*").eq("id", post.account_id).single()) as AccountRow;

  if (acc.is_demo || acc.status !== "connected" || !acc.consent?.scheduled_posts) {
    const ageH = (Date.now() - new Date(post.scheduled_at).getTime()) / 3600e3;
    if (ageH > 6) {
      await fail(post, acc, `Account @${acc.handle} is ${acc.is_demo ? "a demo connection" : acc.status}${acc.consent?.scheduled_posts ? "" : " or has no posting consent"}. Not published.`);
    } else {
      log("skipping post: account not ready", { post: post.id, handle: acc.handle, status: acc.status });
    }
    return;
  }

  // Claim.
  const claimed = must(
    await db()
      .from("posts")
      .update({ status: "publishing", updated_at: new Date().toISOString() })
      .eq("id", post.id)
      .eq("status", "scheduled")
      .eq("version", post.version)
      .select("id"),
  ) as Row[];
  if (claimed.length === 0) return;

  const token = await accessToken(acc);
  const segments: string[] = post.segments;
  const ids: string[] = [...(post.x_post_ids ?? [])];

  for (let i = ids.length; i < segments.length; i++) {
    const key = `post:${post.id}:v${post.version}:seg${i}`;
    const ins = await db()
      .from("audit_log")
      .insert({
        actor: "worker",
        action: "publish_attempt",
        account_id: acc.id,
        post_id: post.id,
        idempotency_key: key,
        detail: { segment: i, of: segments.length },
      });
    if (ins.error) {
      if (ins.error.code === "23505") {
        await fail(
          post,
          acc,
          `A previous attempt for part ${i + 1} has an unknown outcome. Check @${acc.handle} on X before retrying, to avoid a double post.`,
          "other",
        );
        return;
      }
      throw new Error(ins.error.message);
    }

    try {
      const body: Record<string, unknown> = { text: segments[i] };
      if (i > 0) body.reply = { in_reply_to_tweet_id: ids[i - 1] };
      const res = await xFetch<{ data: { id: string } }>(acc.id, "POST /2/tweets", token, "/2/tweets", { method: "POST", body });
      ids.push(res.data.id);
      must(await db().from("posts").update({ x_post_ids: ids }).eq("id", post.id));
      await audit({ action: "publish_ok", account_id: acc.id, post_id: post.id, detail: { segment: i, x_post_id: res.data.id } });
    } catch (e) {
      const err = e as Error;
      const definite = e instanceof XError && e.definite;
      if (definite) {
        // X refused the write, so nothing was posted: release the key so a later retry is possible.
        must(
          await db()
            .from("audit_log")
            .update({ idempotency_key: `${key}:released:${Date.now()}` })
            .eq("idempotency_key", key),
        );
      }
      if (e instanceof XError && e.status === 429 && i === 0) {
        // Nothing posted yet: put it back in the queue for the next window.
        must(await db().from("posts").update({ status: "scheduled" }).eq("id", post.id));
        log("rate limited; will retry", { post: post.id, reset: e.reset });
        return;
      }
      const reason = definite
        ? `X rejected part ${i + 1}: ${err.message}`
        : `Part ${i + 1} outcome unknown (${err.message}). Check @${acc.handle} on X before retrying.`;
      await fail(post, acc, reason, i > 0 ? "finish_thread" : "other", ids);
      return;
    }
  }

  must(
    await db()
      .from("posts")
      .update({ status: "published", published_at: new Date().toISOString(), error: null })
      .eq("id", post.id),
  );
  log("published", { post: post.id, handle: acc.handle, parts: ids.length });
}

async function fail(post: Row, acc: AccountRow, reason: string, kind: "finish_thread" | "other" = "other", ids?: string[]) {
  must(
    await db()
      .from("posts")
      .update({ status: "failed", error: reason, ...(ids ? { x_post_ids: ids } : {}) })
      .eq("id", post.id),
  );
  await audit({ action: "publish_failed", account_id: acc.id, post_id: post.id, detail: { reason } });
  const last = ids && ids.length ? ids[ids.length - 1] : null;
  await createTask({
    account_id: acc.id,
    kind,
    title: kind === "finish_thread" ? `Finish thread on @${acc.handle} by hand (part ${(ids?.length ?? 0) + 1} failed)` : `Check failed post on @${acc.handle}`,
    url: last ? `https://x.com/${acc.handle}/status/${last}` : `https://x.com/${acc.handle}`,
  });
  log("publish failed", { post: post.id, reason });
}
