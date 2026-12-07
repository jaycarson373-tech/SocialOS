# Social OS

A control panel for one operator managing X (Twitter) accounts on behalf of crypto and crypto-adjacent KOL clients: 20–50 clients, 2–5 accounts each. Clients know and consent; every account is managed transparently as that client's own account.

It automates only what X permits through its API for each account individually (approved scheduled posts and threads, token refresh, reading mentions and metrics). Everything X restricts from automation (likes, follows, replies, reposts) goes into a Manual Action Queue the operator works through by hand.

## What's in the repo

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js 15 (App Router, TypeScript, Tailwind v4) operator console. Self-contained, deploys to Vercel. |
| `apps/worker` | Node/TypeScript worker: publishes approved posts, refreshes tokens, syncs mentions and metrics. Deploys to Railway. |
| `supabase/schema.sql` | Postgres schema with RLS for Supabase. |
| `docs/x-rules.md` | X API pricing, limits, OAuth and automation rules, with sources and the date checked. Rendered on the Compliance page. |
| `docs/pricing.md` | Operator notes on packaging and pricing the service. |

### Web app features

- **Today**: a run sheet of the next 30 hours with a live "now" line, plus what needs you (changes requested, failures, manual tasks, approvals outstanding, unread mentions).
- **Clients and accounts**: client list and detail, voice profile, X accounts per client, consent checklist per account, X OAuth 2.0 PKCE connect (or a clearly marked demo connection).
- **Calendar**: week and month views, filter by client and status. Drafts, awaiting client, changes requested, scheduled, posted, failed.
- **Composer**: threads, UTC scheduling, live checks (280 weighted chars, max one cashtag, link cost notice, banned words, duplicate guard across all managed accounts), AI drafting in the client's voice.
- **Approval flow**: one shareable link per batch (random token, only its SHA-256 is stored, 14-day expiry). The client approves or requests changes per post. Editing an approved post sends it back for approval. Operator can record an off-platform approval with a note (audited).
- **Mentions inbox**: read-only, per account. "Queue a reply" turns a mention into a manual task.
- **Manual Action Queue**: one-click "Open in X" tasks grouped by account, done by hand. Tasks that would make one managed account engage with another are refused.
- **Analytics**: per client and account, last 28 days. **Weekly report**: printable / save as PDF.
- **Settings**: what's configured (never secret values), estimated X API spend, audit log.
- **Compliance**: renders `docs/x-rules.md`.

### Demo mode

With **no environment variables**, the web app runs entirely on in-memory demo data (five fictional clients, eleven accounts, posts, mentions, metrics) and shows a **Demo** badge. Nothing reaches X. On serverless hosts each instance has its own copy, so demo edits can reset.

## Run locally

```bash
cd apps/web
npm install
npm run dev        # http://localhost:3000, demo mode
```

`npm run build` copies `docs/x-rules.md` into `apps/web/content/` first (the copy is committed, so Vercel builds work with Root Directory = `apps/web`).

## Import to Vercel

1. New Project, import this repo.
2. **Root Directory: `apps/web`**. Framework preset: Next.js. Leave build/install commands as default.
3. Add environment variables (all optional; with none you get demo mode):

| Variable | Needed for | Notes |
| --- | --- | --- |
| `SUPABASE_URL` | Real data | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Real data | Server only. Never expose. |
| `ADMIN_PASSWORD` | Sign-in (option A) | Single operator password |
| `SESSION_SECRET` | Sign-in | Long random string, signs the session cookie (`openssl rand -hex 32`) |
| `SUPABASE_ANON_KEY` | Sign-in (option B) | Enables Supabase Auth email + password, used server-side only |
| `OPERATOR_EMAILS` | Sign-in (option B) | Comma-separated allowlist |
| `X_CLIENT_ID` / `X_CLIENT_SECRET` | Connecting accounts | From the X Developer Console (OAuth 2.0, confidential client) |
| `APP_URL` | Connecting accounts, approval links | e.g. `https://socialos.example.com`. X callback: `${APP_URL}/api/x/callback` |
| `TOKEN_ENCRYPTION_KEY` | Connecting accounts | 32 bytes, `openssl rand -hex 32`. Same value on the worker. |
| `ANTHROPIC_API_KEY` | AI drafting | Without it, drafts are clearly labelled demo templates |
| `ANTHROPIC_MODEL` | AI drafting | Default `claude-sonnet-5-5` |
| `POSTING_ENABLED` | Display | Default `false`. The worker enforces it. |
| `SYNC_MENTIONS_ENABLED` / `SYNC_METRICS_ENABLED` | Display | Default `false`. The worker enforces them. |

No variable uses the `NEXT_PUBLIC_` prefix, so none reach the browser.

Login is required whenever `ADMIN_PASSWORD` or Supabase Auth is configured. With neither set, the console is open: only use that for demo deployments.

## Supabase setup

1. Create a project. In the SQL editor, run `supabase/schema.sql`.
2. Copy the project URL and service role key into Vercel and Railway.
3. Optional (Supabase Auth sign-in): create your user under Authentication, set `SUPABASE_ANON_KEY` and `OPERATOR_EMAILS` on Vercel, and insert yourself into `public.operators` if you will ever query with a user session.

RLS is enabled on every table. The app and worker use the service role server-side; the anon key can read nothing. Token columns are revoked from the `authenticated` and `anon` roles.

## X developer app

1. In the X Developer Console create one app (one app for the whole service; X forbids multiple apps for the same use case).
2. Enable OAuth 2.0, type **Web App (confidential client)**. Callback URL: `https://<your-domain>/api/x/callback`. Website URL: your domain (it shows as the source label on posts).
3. Scopes requested by Social OS: `tweet.read tweet.write users.read offline.access`. It never requests `like.write` or `follows.write`.
4. Buy pay-per-use credits and set a monthly spending limit.

To connect a client account: record their consent on the account page, then click **Connect with X** while signed in to X as that account. The callback checks the authorised handle matches.

## Worker on Railway

1. New service from this repo, **Root Directory: `apps/worker`**. `railway.json` sets `npm ci && npm run build` and `npm start`.
2. Run **one replica** (X rotates refresh tokens; two workers would race).
3. Variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TOKEN_ENCRYPTION_KEY`, `X_CLIENT_ID`, `X_CLIENT_SECRET`, and the flags `POSTING_ENABLED`, `SYNC_MENTIONS_ENABLED`, `SYNC_METRICS_ENABLED` (all default `false`). Optional: `TICK_SECONDS` (60), `MENTIONS_INTERVAL_MINUTES` (30), `METRICS_INTERVAL_HOURS` (24), `MAX_POSTS_PER_TICK` (5), `PORT` (enables `/health`).

Each tick: refresh tokens expiring within 15 minutes, publish due posts, sync mentions, sync metrics. Publishing rules:

- Only `status = scheduled` and `approval_status = approved` (also a DB constraint), account connected, posting consent recorded, not a demo connection.
- The post is claimed with a conditional update, then an `audit_log` row with idempotency key `post:<id>:v<version>:seg<n>` is written **before** each X call. If a key already exists, the outcome of an earlier attempt is unknown, so the worker stops and asks a human instead of risking a double post.
- If X rejects a thread reply, the post is marked failed and a "Finish thread" task lands in the Manual Action Queue. Posts stuck in `publishing` for 10 minutes are marked failed for review.

```bash
cd apps/worker && npm install && npx tsc --noEmit && npm run build && npm start
```

## Compliance summary

Full detail and sources: [`docs/x-rules.md`](docs/x-rules.md) (checked 2026-12-06).

- Self-serve X API is pay-per-use: about $0.015 per post, $0.20 per post with a link, $0.005 per post read; 3M post reads per month cap.
- Per user: 200 posts per 15 minutes, 300 posts+reposts per 3 hours. Self-serve API posts may carry at most one cashtag, and API replies are only accepted when the original author summoned the account.
- X forbids automated likes, bulk or automated following, unsolicited automated replies, AI reply bots without written approval, duplicate content across accounts, account farms, trend manipulation and non-API automation. OAuth alone isn't consent: clients must be told exactly what is automated and can opt out.
- Social OS therefore automates only approved original posts and read-only syncs, keeps everything else manual, requests minimal scopes, blocks duplicate content across managed accounts, refuses tasks that would make managed accounts boost each other, encrypts tokens with AES-256-GCM server-side, and defaults every automation flag to off.

There are deliberately no features for making accounts look independent, coordinating accounts, rotating identities/IPs/devices, or evading detection.

## Known gaps

- Times are UTC everywhere; no per-client time zone yet.
- No media uploads (text posts and threads only).
- Per-post metrics aren't stored; reports use daily account totals.
- Approval links are per batch; there's no client login.
- Demo mode state is per server instance.
