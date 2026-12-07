import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

/**
 * X OAuth 2.0 Authorization Code with PKCE (confidential client).
 * Docs: https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code
 *
 * Scope minimisation: we never request like.write or follows.write. Social OS
 * does not automate likes or follows, so it should not be able to.
 */
export const X_SCOPES = ["tweet.read", "tweet.write", "users.read", "offline.access"];
const AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
const TOKEN_URL = "https://api.x.com/2/oauth2/token";

export function pkcePair() {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function redirectUri(origin: string): string {
  return `${env.appUrl ?? origin}/api/x/callback`;
}

export function authorizeUrl(p: { state: string; challenge: string; redirectUri: string }): string {
  const u = new URL(AUTHORIZE_URL);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", env.xClientId!);
  u.searchParams.set("redirect_uri", p.redirectUri);
  u.searchParams.set("scope", X_SCOPES.join(" "));
  u.searchParams.set("state", p.state);
  u.searchParams.set("code_challenge", p.challenge);
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

export interface TokenResponse {
  token_type: string;
  expires_in: number;
  access_token: string;
  refresh_token?: string;
  scope: string;
}

export async function exchangeCode(code: string, verifier: string, redirect: string): Promise<TokenResponse> {
  const basic = Buffer.from(`${env.xClientId}:${env.xClientSecret}`).toString("base64");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${basic}` },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirect,
      code_verifier: verifier,
      client_id: env.xClientId!,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`X token exchange failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as TokenResponse;
}

export async function fetchMe(accessToken: string): Promise<{ id: string; username: string; name: string }> {
  const res = await fetch("https://api.x.com/2/users/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`X /2/users/me failed (${res.status})`);
  const json = (await res.json()) as { data: { id: string; username: string; name: string } };
  return json.data;
}
