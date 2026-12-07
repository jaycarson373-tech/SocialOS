import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/data/store";
import { config } from "@/lib/env";
import { currentOperator } from "@/lib/auth";
import { decryptToken, encryptToken } from "@/lib/crypto";
import { exchangeCode, fetchMe, redirectUri } from "@/lib/x";

export const dynamic = "force-dynamic";
const OAUTH_COOKIE = "sos_oauth";

export async function GET(req: NextRequest) {
  const op = await currentOperator();
  const sp = req.nextUrl.searchParams;
  let saved: { state: string; verifier: string; accountId: string; t: number } | null = null;
  try {
    const raw = req.cookies.get(OAUTH_COOKIE)?.value;
    saved = raw ? JSON.parse(decryptToken(raw)) : null;
  } catch {
    saved = null;
  }
  const accountId = saved?.accountId ?? "";
  const done = (q: string) => {
    const res = NextResponse.redirect(new URL(`/accounts/${accountId}?${q}`, req.nextUrl.origin));
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/x" });
    return res;
  };

  if (!config.xConfigured) return done("error=" + encodeURIComponent("X OAuth isn't configured."));
  if (!saved || Date.now() - saved.t > 600_000) return done("error=" + encodeURIComponent("The connection attempt expired. Try again."));
  if (sp.get("error")) return done("error=" + encodeURIComponent(`X said: ${sp.get("error")}`));
  if (!sp.get("state") || sp.get("state") !== saved.state) return done("error=" + encodeURIComponent("State mismatch. Try connecting again."));

  try {
    const store = await getStore();
    const account = await store.getAccount(accountId);
    if (!account) return done("error=" + encodeURIComponent("Account not found."));
    const tok = await exchangeCode(sp.get("code") ?? "", saved.verifier, redirectUri(req.nextUrl.origin));
    const me = await fetchMe(tok.access_token);
    if (account.handle.toLowerCase() !== me.username.toLowerCase()) {
      // The operator was signed into a different X account in the browser.
      return done(
        "error=" +
          encodeURIComponent(`You authorised @${me.username}, but this record is @${account.handle}. Sign in to X as @${account.handle} and try again.`),
      );
    }
    await store.saveConnection(accountId, {
      xUserId: me.id,
      handle: me.username,
      displayName: me.name,
      accessTokenEnc: encryptToken(tok.access_token),
      refreshTokenEnc: tok.refresh_token ? encryptToken(tok.refresh_token) : undefined,
      expiresAt: new Date(Date.now() + tok.expires_in * 1000).toISOString(),
      scopes: tok.scope.split(" "),
    });
    await store.audit({ actor: op, action: "account_connected", accountId, detail: { xUserId: me.id, scopes: tok.scope } });
    return done("connected=1");
  } catch (e) {
    return done("error=" + encodeURIComponent((e as Error).message.slice(0, 200)));
  }
}
