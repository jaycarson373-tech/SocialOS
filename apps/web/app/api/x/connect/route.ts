import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/data/store";
import { config } from "@/lib/env";
import { currentOperator } from "@/lib/auth";
import { encryptToken, randomToken } from "@/lib/crypto";
import { authorizeUrl, pkcePair, redirectUri } from "@/lib/x";

export const dynamic = "force-dynamic";
const OAUTH_COOKIE = "sos_oauth";

/** Starts X OAuth 2.0 PKCE for one client account. */
export async function GET(req: NextRequest) {
  await currentOperator();
  const accountId = req.nextUrl.searchParams.get("account") ?? "";
  const back = (msg: string) =>
    NextResponse.redirect(new URL(`/accounts/${accountId}?error=${encodeURIComponent(msg)}`, req.nextUrl.origin));

  if (!config.xConfigured) return back("X OAuth isn't configured. This is demo mode; use Simulate connection.");
  const store = await getStore();
  const account = await store.getAccount(accountId);
  if (!account) return back("Account not found.");
  if (!account.consent.scheduledPosts) return back("Record the client's consent before connecting.");

  const { verifier, challenge } = pkcePair();
  const state = randomToken(24);
  const res = NextResponse.redirect(authorizeUrl({ state, challenge, redirectUri: redirectUri(req.nextUrl.origin) }));
  // Verifier and state live in an encrypted, httpOnly, short-lived cookie.
  res.cookies.set(OAUTH_COOKIE, encryptToken(JSON.stringify({ state, verifier, accountId, t: Date.now() })), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/x",
    maxAge: 600,
  });
  return res;
}
