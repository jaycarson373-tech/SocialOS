import { cfg, log } from "./config.js";
import { db, must, audit, type AccountRow } from "./db.js";
import { decryptToken, encryptToken } from "./crypto.js";

/**
 * Minimal X API v2 client, per account, with rate-limit bookkeeping from the
 * x-rate-limit-* headers. Docs: https://docs.x.com/x-api/fundamentals/rate-limits
 */
const API = "https://api.x.com";

export class XError extends Error {
  constructor(
    public status: number,
    public body: string,
    public reset?: number,
  ) {
    super(`X API ${status}: ${body.slice(0, 300)}`);
  }
  /** True when X definitely did not perform the write (it answered with an error). */
  get definite(): boolean {
    return this.status >= 400 && this.status < 500;
  }
}

const limits = new Map<string, { remaining: number; reset: number }>();

export function limited(accountId: string, endpoint: string): boolean {
  const l = limits.get(`${accountId}:${endpoint}`);
  return Boolean(l && l.remaining <= 0 && Date.now() / 1000 < l.reset);
}

export async function xFetch<T>(
  accountId: string,
  endpoint: string,
  token: string,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (limited(accountId, endpoint)) throw new XError(429, "local rate-limit window not reset yet");
  const res = await fetch(API + path, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const rem = res.headers.get("x-rate-limit-remaining");
  const reset = res.headers.get("x-rate-limit-reset");
  if (rem !== null && reset !== null) limits.set(`${accountId}:${endpoint}`, { remaining: Number(rem), reset: Number(reset) });
  const text = await res.text();
  if (!res.ok) {
    if (res.status === 429) limits.set(`${accountId}:${endpoint}`, { remaining: 0, reset: Number(reset ?? Date.now() / 1000 + 900) });
    throw new XError(res.status, text, reset ? Number(reset) : undefined);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

/** Returns a valid access token for the account, refreshing (and rotating) if needed. */
export async function accessToken(acc: AccountRow): Promise<string> {
  if (!acc.access_token_enc) throw new Error(`@${acc.handle} has no token`);
  const expires = acc.token_expires_at ? new Date(acc.token_expires_at).getTime() : 0;
  if (expires - Date.now() > 5 * 60_000) return decryptToken(acc.access_token_enc);
  return refresh(acc);
}

export async function refresh(acc: AccountRow): Promise<string> {
  if (!acc.refresh_token_enc) throw new Error(`@${acc.handle} token expired and no refresh token; reconnect the account`);
  const basic = Buffer.from(`${cfg.xClientId}:${cfg.xClientSecret}`).toString("base64");
  const res = await fetch(`${API}/2/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${basic}` },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: decryptToken(acc.refresh_token_enc),
      client_id: cfg.xClientId!,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 400 || res.status === 401) {
      must(await db().from("accounts").update({ status: "error" }).eq("id", acc.id));
      await audit({ action: "token_refresh_failed", account_id: acc.id, detail: { status: res.status } });
      log("token refresh rejected; account needs reconnecting", { handle: acc.handle, status: res.status });
    }
    throw new XError(res.status, body);
  }
  const tok = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number; scope: string };
  const update = {
    access_token_enc: encryptToken(tok.access_token),
    refresh_token_enc: tok.refresh_token ? encryptToken(tok.refresh_token) : acc.refresh_token_enc,
    token_expires_at: new Date(Date.now() + tok.expires_in * 1000).toISOString(),
    scopes: tok.scope.split(" "),
  };
  must(await db().from("accounts").update(update).eq("id", acc.id));
  Object.assign(acc, update);
  await audit({ action: "token_refresh", account_id: acc.id });
  return tok.access_token;
}
