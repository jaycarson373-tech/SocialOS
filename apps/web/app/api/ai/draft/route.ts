import { NextResponse } from "next/server";
import { getStore } from "@/lib/data/store";
import { draftPosts } from "@/lib/ai";
import { currentOperator } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await currentOperator();
  } catch {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { accountId?: string; brief?: string; thread?: boolean; count?: number };
  const store = await getStore();
  const account = body.accountId ? await store.getAccount(body.accountId) : null;
  if (!account) return NextResponse.json({ error: "Pick an account first." }, { status: 400 });
  const [client, voice] = await Promise.all([store.getClient(account.clientId), store.getVoice(account.clientId)]);
  const result = await draftPosts({
    clientName: client?.name ?? account.handle,
    handle: account.handle,
    voice,
    brief: String(body.brief ?? "").slice(0, 1000),
    thread: Boolean(body.thread),
    count: Math.min(Math.max(Number(body.count) || 3, 1), 5),
  });
  return NextResponse.json(result);
}
