import "server-only";

/**
 * All configuration is server-side. Nothing here is prefixed NEXT_PUBLIC_,
 * so none of it can reach the browser bundle.
 */
function str(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}
function flag(name: string): boolean {
  return str(name)?.toLowerCase() === "true";
}

export const env = {
  supabaseUrl: str("SUPABASE_URL"),
  supabaseServiceKey: str("SUPABASE_SERVICE_ROLE_KEY"),
  supabaseAnonKey: str("SUPABASE_ANON_KEY"),
  operatorEmails: (str("OPERATOR_EMAILS") ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
  adminPassword: str("ADMIN_PASSWORD"),
  sessionSecret: str("SESSION_SECRET"),
  tokenKey: str("TOKEN_ENCRYPTION_KEY"),
  xClientId: str("X_CLIENT_ID"),
  xClientSecret: str("X_CLIENT_SECRET"),
  appUrl: str("APP_URL"),
  anthropicKey: str("ANTHROPIC_API_KEY"),
  anthropicModel: str("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5",
  postingEnabled: flag("POSTING_ENABLED"),
  syncMentionsEnabled: flag("SYNC_MENTIONS_ENABLED"),
  syncMetricsEnabled: flag("SYNC_METRICS_ENABLED"),
};

export const config = {
  /** Supabase persistence is used when URL + service key are set. */
  get useSupabase() {
    return Boolean(env.supabaseUrl && env.supabaseServiceKey);
  },
  /** Demo mode: no database configured, in-memory demo data. */
  get demo() {
    return !this.useSupabase;
  },
  get xConfigured() {
    return Boolean(env.xClientId && env.xClientSecret && env.tokenKey && this.useSupabase);
  },
  get aiConfigured() {
    return Boolean(env.anthropicKey);
  },
  get supabaseAuth() {
    return Boolean(env.supabaseUrl && env.supabaseAnonKey);
  },
  /** Login is required when any auth method is configured. */
  get authRequired() {
    return Boolean(env.adminPassword || this.supabaseAuth);
  },
};
