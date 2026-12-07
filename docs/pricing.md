# Pricing the service (operator notes)

Internal notes for selling account management to KOL clients. Not public marketing copy. Numbers are starting points; adjust after the first ten clients.

## What the client is buying

Your time and judgement, not software. Social OS is how you deliver it. Every package includes:

- A voice profile built with the client (tone, topics, banned words, sample posts).
- Drafted posts in their voice, edited by you.
- A private approval link. Nothing goes out without their approval.
- Scheduled publishing of approved posts and threads through X's official API.
- A weekly report (impressions, engagement rate, follower change, what went out, what's next).
- A read-only mentions digest, with replies you write by hand when they ask.

What every client hears on the onboarding call, in plain words:

- Likes, follows, replies and reposts are never automated. If they want you to engage on their behalf, you do it by hand, and it's billed as engagement time.
- You will not make their accounts boost each other or anyone else's, will not buy engagement, and will not post the same content across accounts. These break X's rules and put their account at risk.
- They can pause or revoke access at any time (in X under Apps and sessions, or by telling you).

## Packages

| | Core | Growth | Pro |
| --- | --- | --- | --- |
| Accounts | 1–2 | up to 3 | up to 5 |
| Posts per account per week | 5 | 10 | 14 + 2 threads |
| Approval rounds | weekly batch | twice weekly | same-day |
| Weekly report | yes | yes | yes + monthly call |
| Manual engagement time | none | 1 h / week | 3 h / week |
| Suggested price (USD / month) | $600 | $1,200 | $2,500 |

Setup fee: $300 one-off (voice profile, consent checklist, connecting accounts, first two weeks of drafts).

Accept stablecoins or card. Bill monthly in advance. Pause rather than cancel when a client goes quiet; paused clients keep their voice profile.

## Costs to cover

Per month, rough, at 30 clients / ~100 accounts:

| Item | Estimate |
| --- | --- |
| X API posts: ~100 accounts x 8 posts/week x 4.3 weeks x $0.015 | ~$52 |
| X API link posts (keep rare: $0.20 each) | $0–40 |
| X API reads: mentions + metrics, if enabled (see Settings for the live estimate) | $50–300 |
| Anthropic API for drafting | $20–80 |
| Vercel, Supabase, Railway | $45–80 |
| **Total** | **~$170–550** |

The Settings page shows an estimate from what's actually on the calendar. Set a spending limit in the X Developer Console.

## Rules of thumb

- Cap yourself at ~35 active clients solo. Approval chasing is the hidden time sink.
- Link posts cost about 13x a plain post on X's API. Put links in a reply the client posts by hand, or price them in.
- Crypto clients: X rejects API posts with more than one cashtag. Set that expectation up front.
- Never take a client who wants guaranteed follower numbers or "engagement pods". It's against X's rules and the account is theirs to lose.
