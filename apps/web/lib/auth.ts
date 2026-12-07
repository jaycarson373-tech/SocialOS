import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { config } from "@/lib/env";

/** Identity of the signed-in operator, used for audit rows. */
export async function currentOperator(): Promise<string> {
  if (!config.authRequired) return "demo-operator";
  const jar = await cookies();
  const s = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!s) throw new Error("Not signed in");
  return s.sub;
}
