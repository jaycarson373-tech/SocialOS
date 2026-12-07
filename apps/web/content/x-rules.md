# X platform rules for Social OS

Checked: 2026-12-06. X changes pricing and policy often. Re-check the linked sources before relying on any number here, and update this file (and the date) when something moves.

Social OS manages client X accounts transparently, on each client's behalf, with their consent. Every feature is designed around the rules below. When the rules and a feature disagree, the rules win and the feature changes.

## 1. Access and pricing

- **Self-serve access is pay-per-use.** No monthly subscription: you buy credits in the Developer Console and each request is deducted. Legacy Basic/Pro plans are being retired; Enterprise is a sales conversation. Source: [X API pricing](https://docs.x.com/x-api/getting-started/pricing).
- **Prices we plan around** (per the pricing page, Oct–Dec 2026; confirm in the console):

  | Action | Price |
  | --- | --- |
  | Post create | $0.015 per request |
  | Post create containing a URL | $0.200 per request |
  | Post create, summoned reply | $0.010 per request |
  | Post read | $0.005 per post returned |
  | User read | $0.010 per user returned |
  | Owned reads (`/2/users/{id}/…` when the authed user owns the app) | $0.001 per resource |

  Client accounts do not own our developer app, so their mention/timeline reads are billed at the normal read rate, not the owned-read rate.
- **Read cap:** pay-per-use is capped at 3 million post reads per monthly billing cycle. Spending limits can be set per cycle; requests are blocked once hit. Source: [pricing](https://docs.x.com/x-api/getting-started/pricing).
- **One app per use case.** Don't register several apps for the same or overlapping use case (dev/prod pair is fine), and don't make clients register their own apps. Source: [Restricted use cases](https://docs.x.com/developer-terms/restricted-use-cases).

**Social OS design:** one developer app for the whole service. Settings shows an estimated monthly spend from your schedule. Links in posts are flagged in the composer because they cost ~13x more. Mention and metric sync are off by default (`SYNC_MENTIONS_ENABLED`, `SYNC_METRICS_ENABLED`) and run on a slow, configurable interval.

## 2. Posting endpoint and rate limits

- `POST https://api.x.com/2/tweets` creates a post on behalf of the authenticated user (OAuth 2.0 PKCE or OAuth 1.0a user context). Source: [Manage posts integration guide](https://docs.x.com/x-api/posts/manage-tweets/integrate).
- Per-user limits: **200 POST requests / 15 min**, **50 DELETE / 15 min**, plus a combined **300 posts+reposts / 3 hours** per user. Source: same guide.
- **Self-serve restrictions** (Enterprise exempt), same guide:
  - **Max one cashtag per post.** Posts with more than one `$TICKER` are rejected. This matters for crypto clients.
  - **Replies are only accepted when the original author summoned the replying account** (they @mentioned it or quoted its post). Other replies are rejected.
  - Quote posts via `quote_tweet_id` require Enterprise.
  - Your app's name and website appear as the **source label** on API posts.
- `GET /2/users/:id/mentions`: 180 requests / 15 min per user, `tweet.read users.read` scopes. Source: [Timelines](https://docs.x.com/x-api/posts/timelines).
- On HTTP 429, read `x-rate-limit-reset` and wait. Source: [Rate limits](https://docs.x.com/x-api/fundamentals/rate-limits).

**Social OS design:** the composer blocks more than one cashtag and over-length posts. Threads are posted as a chain of self-replies; if X rejects a thread reply under the summoned-reply rule (X has not clearly said whether self-replies count; third-party reports say threads still work), the worker stops, marks the post `failed`, and creates a Manual Action Queue task to finish it by hand. Replies to other people are never automated. The worker keeps far below the limits (one account, one post per tick) and backs off on 429.

## 3. Authentication: OAuth 2.0 Authorization Code with PKCE

- Authorize at `https://x.com/i/oauth2/authorize` with `response_type=code`, `client_id`, `redirect_uri`, `scope`, `state`, `code_challenge`, `code_challenge_method=S256`. Exchange at `https://api.x.com/2/oauth2/token`; confidential clients send HTTP Basic auth with client ID and secret. Source: [User access token guide](https://docs.x.com/fundamentals/authentication/oauth-2-0/user-access-token).
- Access tokens last **two hours**. A refresh token is issued only if `offline.access` is requested. Source: [Authorization code flow](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code).
- Scopes include `tweet.read`, `tweet.write`, `users.read`, `offline.access`, `like.write`, `follows.write`, etc. Same source.

**Social OS design:** we request only `tweet.read tweet.write users.read offline.access`. We deliberately do **not** request `like.write` or `follows.write`, so the app cannot like or follow even by mistake. Tokens are encrypted with AES-256-GCM using a server-only key before they touch the database, and are never sent to the browser.

## 4. Automation rules

Source: [X Automation rules](https://help.x.com/en/rules-and-policies/x-automation) (page marked "Updated April 2026"), [Developer guidelines](https://docs.x.com/developer-guidelines), [Developer Policy](https://docs.x.com/developer-terms/policy), [Rules and best practices](https://help.x.com/en/rules-and-policies/x-rules-and-best-practices).

| Activity | X's rule | What Social OS does |
| --- | --- | --- |
| Scheduled original posts | Allowed when not spammy or duplicative | Automated, only after the client approves each post, only if `POSTING_ENABLED=true` |
| Likes | "You may not like posts or hide replies in an automated manner." Likes must be directly initiated by the user | Never automated. Manual Action Queue only |
| Follows / unfollows | No bulk, aggressive or indiscriminate following; follower-growth apps prohibited | Never automated. Manual Action Queue only |
| Replies / mentions | Only to users who opted in, one reply per interaction, no keyword-triggered replies. Self-serve API also requires being summoned | Never automated. Mentions inbox is read-only; replies open in X for the operator to write by hand |
| AI reply bots | Require prior written approval from X | Not built. AI is used only to draft posts a human edits and a client approves |
| Reposts | Bulk, aggressive or spammy reposting violates the rules | Not automated. Manual queue |
| DMs | No unsolicited bulk/automated DMs | Not built |
| Duplicate content | No duplicative or substantially similar posts on one account or across multiple accounts you operate | Duplicate guard blocks scheduling near-identical text on two managed accounts |
| Multiple accounts | No account farms or duplicate accounts for the same purpose; related but non-duplicative accounts are allowed | Each account belongs to one real client, with its own voice and content |
| Trending topics | No automated posting about trends or trend manipulation | No trend-jacking features |
| Acting through another user's account | OAuth alone is not enough consent: describe the actions, get express consent, honour opt-outs, re-consent if the purpose changes | Consent checklist recorded per account; client can pause or revoke at any time |
| Non-API automation | Scripting the website or browser automation can mean permanent suspension | API only. No browser automation, scraping, proxies or device rotation |
| Rate limits | Don't abuse the API or circumvent limits | Respect headers, back off on 429, never spread load across apps |

## 5. Hard product rules derived from the above

1. Automate only what the API permits for each account individually: approved scheduled posts and threads, token refresh, reading that account's mentions and metrics.
2. Likes, follows, replies, reposts and any engagement X restricts from automation go to the **Manual Action Queue**: one-click tasks that open X so the operator does them by hand, one at a time. There is no "open all".
3. No features that make accounts look independent of each other, coordinate managed accounts to boost each other, rotate identities/IPs/devices, or evade detection. Manual tasks that target a post or profile belonging to another managed client are refused.
4. Every publish writes an audit row with an idempotency key before calling X, so a retry can never double-post.
5. Feature flags default to off.

## 6. Sources

- X API pricing: https://docs.x.com/x-api/getting-started/pricing
- Manage posts (create/delete, limits, reply and cashtag restrictions): https://docs.x.com/x-api/posts/manage-tweets/integrate
- Rate limits: https://docs.x.com/x-api/fundamentals/rate-limits
- Mentions timeline: https://docs.x.com/x-api/posts/timelines
- OAuth 2.0 PKCE: https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code and https://docs.x.com/fundamentals/authentication/oauth-2-0/user-access-token
- Automation rules: https://help.x.com/en/rules-and-policies/x-automation
- Developer guidelines: https://docs.x.com/developer-guidelines
- Developer Policy: https://docs.x.com/developer-terms/policy
- Developer Agreement: https://docs.x.com/developer-terms/agreement
- Restricted use cases: https://docs.x.com/developer-terms/restricted-use-cases
- Rules and best practices (following, replies): https://help.x.com/en/rules-and-policies/x-rules-and-best-practices
