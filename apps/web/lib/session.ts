/**
 * Signed session cookie (HMAC-SHA256 via Web Crypto) so it works in both the
 * Edge middleware and Node route handlers. No dependency on "server-only" here
 * because middleware imports it.
 */
export const SESSION_COOKIE = "sos_session";
const MAX_AGE_S = 60 * 60 * 24 * 7;

export type Session = { sub: string; exp: number };

function secret(): string | undefined {
  const s = process.env.SESSION_SECRET?.trim();
  if (s) return s;
  const pw = process.env.ADMIN_PASSWORD?.trim();
  return pw ? `admin-password:${pw}` : undefined;
}

export function authRequired(): boolean {
  return Boolean(
    process.env.ADMIN_PASSWORD?.trim() ||
      (process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_ANON_KEY?.trim()),
  );
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmac(key: string, data: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

function safeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

export async function signSession(sub: string): Promise<{ value: string; maxAge: number }> {
  const key = secret();
  if (!key) throw new Error("Set SESSION_SECRET (or ADMIN_PASSWORD) to enable sign-in.");
  const payload: Session = { sub, exp: Math.floor(Date.now() / 1000) + MAX_AGE_S };
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = b64url(await hmac(key, body));
  return { value: `${body}.${sig}`, maxAge: MAX_AGE_S };
}

export async function verifySession(value: string | undefined): Promise<Session | null> {
  if (!value) return null;
  const key = secret();
  if (!key) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  try {
    const expected = await hmac(key, body);
    if (!safeEqual(expected, fromB64url(sig))) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as Session;
    if (typeof payload.exp !== "number" || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}
