function str(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}
function num(name: string, d: number): number {
  const n = Number(str(name));
  return Number.isFinite(n) && n > 0 ? n : d;
}
const flag = (name: string) => str(name)?.toLowerCase() === "true";

export const cfg = {
  supabaseUrl: str("SUPABASE_URL"),
  supabaseKey: str("SUPABASE_SERVICE_ROLE_KEY"),
  xClientId: str("X_CLIENT_ID"),
  xClientSecret: str("X_CLIENT_SECRET"),
  hasTokenKey: Boolean(str("TOKEN_ENCRYPTION_KEY")),
  postingEnabled: flag("POSTING_ENABLED"),
  syncMentions: flag("SYNC_MENTIONS_ENABLED"),
  syncMetrics: flag("SYNC_METRICS_ENABLED"),
  tickSeconds: num("TICK_SECONDS", 60),
  mentionsIntervalMin: num("MENTIONS_INTERVAL_MINUTES", 30),
  metricsIntervalHours: num("METRICS_INTERVAL_HOURS", 24),
  maxPostsPerTick: num("MAX_POSTS_PER_TICK", 5),
  port: str("PORT"),
};

export function assertConfig(): string[] {
  const missing: string[] = [];
  if (!cfg.supabaseUrl) missing.push("SUPABASE_URL");
  if (!cfg.supabaseKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!cfg.hasTokenKey) missing.push("TOKEN_ENCRYPTION_KEY");
  if (!cfg.xClientId) missing.push("X_CLIENT_ID");
  if (!cfg.xClientSecret) missing.push("X_CLIENT_SECRET");
  return missing;
}

export const log = (msg: string, extra?: Record<string, unknown>) =>
  console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...extra }));
