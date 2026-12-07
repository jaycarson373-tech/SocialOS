import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cfg } from "./config.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;

let client: SupabaseClient | null = null;
export function db(): SupabaseClient {
  if (!client) {
    client = createClient(cfg.supabaseUrl!, cfg.supabaseKey!, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

export function must(res: { data: unknown; error: { message: string; code?: string } | null }): any {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code });
  return res.data;
}

export interface AccountRow {
  id: string;
  client_id: string;
  x_user_id: string | null;
  handle: string;
  status: string;
  access_token_enc: string | null;
  refresh_token_enc: string | null;
  token_expires_at: string | null;
  consent: { scheduled_posts?: boolean; read_mentions?: boolean; read_metrics?: boolean };
  last_mentions_sync_at: string | null;
  last_metrics_sync_at: string | null;
  mentions_since_id: string | null;
  is_demo: boolean;
}

export async function audit(e: {
  action: string;
  account_id?: string | null;
  post_id?: string | null;
  idempotency_key?: string | null;
  detail?: Record<string, unknown>;
}): Promise<void> {
  must(await db().from("audit_log").insert({ actor: "worker", detail: {}, ...e }));
}

export async function createTask(t: { account_id: string; kind: string; title: string; url: string }): Promise<void> {
  must(await db().from("manual_tasks").insert({ ...t, source: "worker", due_at: new Date().toISOString() }));
}
