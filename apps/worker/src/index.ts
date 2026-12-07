import { createServer } from "node:http";
import { assertConfig, cfg, log } from "./config.js";
import { publishDue } from "./jobs/publish.js";
import { refreshTokens, syncMentions, syncMetrics } from "./jobs/sync.js";

/**
 * Social OS worker. One loop, one replica.
 * Does only what X permits via the API for each account individually:
 * publish approved posts, refresh tokens, read mentions and metrics.
 * It never likes, follows, replies to others, reposts or sends DMs.
 */
let running = true;
let lastTick: string | null = null;

async function tick() {
  await refreshTokens();
  await publishDue();
  await syncMentions();
  await syncMetrics();
  lastTick = new Date().toISOString();
}

async function main() {
  const missing = assertConfig();
  if (missing.length) {
    log("worker idle: missing configuration", { missing });
    // Stay alive so Railway doesn't crash-loop; re-check every few minutes.
  }
  log("worker started", {
    posting: cfg.postingEnabled,
    mentions: cfg.syncMentions,
    metrics: cfg.syncMetrics,
    tickSeconds: cfg.tickSeconds,
  });

  if (cfg.port) {
    createServer((req, res) => {
      res.writeHead(req.url === "/health" ? 200 : 404, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, lastTick, posting: cfg.postingEnabled }));
    }).listen(Number(cfg.port));
  }

  while (running) {
    if (assertConfig().length === 0) {
      try {
        await tick();
      } catch (e) {
        log("tick failed", { error: (e as Error).message });
      }
    }
    await new Promise((r) => setTimeout(r, (assertConfig().length ? 300 : cfg.tickSeconds) * 1000));
  }
}

for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.on(sig, () => {
    log("shutting down", { sig });
    running = false;
    setTimeout(() => process.exit(0), 2000).unref();
  });
}

main();
