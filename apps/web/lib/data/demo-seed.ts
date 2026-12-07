import type {
  Account,
  Approval,
  AuditEntry,
  Client,
  ManualTask,
  Mention,
  MetricsDay,
  Post,
  VoiceProfile,
} from "@/lib/types";

/**
 * Realistic but entirely fictional demo data. Every name and handle here is
 * invented. Dates are generated relative to "now" so the calendar always has
 * something on it.
 */

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (d: Date) => d.toISOString();
const dayStr = (d: Date) => d.toISOString().slice(0, 10);

interface SeedClient {
  id: string;
  name: string;
  color: string;
  plan: string;
  contactEmail: string;
  notes: string;
  accounts: { id: string; handle: string; displayName: string; followers: number }[];
  voice: Omit<VoiceProfile, "clientId" | "updatedAt">;
  pool: string[];
}

const CLIENTS: SeedClient[] = [
  {
    id: "c-mara",
    name: "Mara Quill",
    color: "#338ced",
    plan: "growth",
    contactEmail: "mara@example.com",
    notes: "DeFi researcher. Wants two long threads a week, everything else short. Approves on Sunday evenings.",
    accounts: [
      { id: "a-maraquill", handle: "maraquill", displayName: "Mara Quill", followers: 48210 },
      { id: "a-quillresearch", handle: "quillresearch", displayName: "Quill Research", followers: 12940 },
    ],
    voice: {
      tone: "Calm, precise, slightly dry. Explains mechanisms, never hypes. Uses numbers.",
      topics: ["lending markets", "stablecoin yields", "protocol risk", "onchain data"],
      bannedWords: ["moon", "lfg", "guaranteed", "financial advice", "wagmi"],
      samplePosts: [
        "Utilisation on most lending markets is back above 80%. That's where rate curves get steep, so borrow costs move fast from here.",
        "A yield is a price someone pays you to take a risk. If you can't name the risk, you're the risk.",
        "Reading audits is a skill. Start with the findings marked 'acknowledged' instead of 'fixed'.",
      ],
      notes: "No price predictions. Always disclose if she holds the token discussed.",
    },
    pool: [
      "Stablecoin supply grew for the 9th straight week. Most of it is sitting in lending markets, not on exchanges. That's a different kind of demand.",
      "Three questions before depositing anywhere: who can upgrade the contract, who can pause it, and where does the yield come from.",
      "Thread: how a lending market actually sets your borrow rate, in five posts.",
      "Onchain data is honest but not self-explanatory. A wallet moving funds is not the same as someone selling.",
      "Protocol risk isn't one number. Oracle risk, admin-key risk and liquidity risk all fail differently.",
      "Weekly reading list is up. Two good post-mortems this week, both worth your time.",
      "If a vault's APY chart looks like a straight line, ask what's smoothing it.",
      "Rates on the big markets compressed again. Cheap leverage tends to find its way into the next thing quickly.",
    ],
  },
  {
    id: "c-theo",
    name: "Theo Vance",
    color: "#e76624",
    plan: "pro",
    contactEmail: "theo@example.com",
    notes: "Web3 gaming creator. Three accounts: main, games coverage, clips. Approves same day via link.",
    accounts: [
      { id: "a-theovance", handle: "theovance", displayName: "Theo Vance", followers: 91320 },
      { id: "a-vancegames", handle: "vancegames", displayName: "Vance Games", followers: 23110 },
      { id: "a-vanceclips", handle: "vance_clips", displayName: "Vance Clips", followers: 8740 },
    ],
    voice: {
      tone: "Energetic, funny, first person. Short sentences. Honest about games he doesn't like.",
      topics: ["web3 games", "playtests", "game economies", "creator life"],
      bannedWords: ["100x", "not financial advice", "guaranteed"],
      samplePosts: [
        "Played the new build for 3 hours. The combat finally feels good. The economy still doesn't.",
        "Hot take: if your game needs a token to be fun, it isn't fun yet.",
        "Stream tonight. We're testing whether the crafting loop survives a full evening.",
      ],
      notes: "Always say when access was provided by the studio.",
    },
    pool: [
      "Playtest notes: movement is great, onboarding is rough, wallet popup in the tutorial is a crime.",
      "Ranking every game I played this month. Number one surprised me.",
      "Studios: please ship a demo before a mint. I will play your demo.",
      "The best game economies I've seen this year all have one thing in common: you can ignore them and still have fun.",
      "Stream at 8pm UTC. Building a base from zero, no shop purchases.",
      "Studio gave me early access to this one. Honest first impressions in the thread.",
      "Patch notes are the most underrated content in gaming. Thread on what changed this week.",
      "Asked 200 viewers why they quit web3 games. The top answer wasn't about money.",
    ],
  },
  {
    id: "c-juno",
    name: "Juno Park",
    color: "#00a888",
    plan: "core",
    contactEmail: "juno@example.com",
    notes: "Macro + onchain flows. One account plus a newsletter account. Prefers morning posts (Asia time).",
    accounts: [
      { id: "a-junopark", handle: "junoparkdata", displayName: "Juno Park", followers: 33870 },
      { id: "a-junoletter", handle: "junoletter", displayName: "The Juno Letter", followers: 6120 },
    ],
    voice: {
      tone: "Analytical, concise, charts-first. Occasional dry humour.",
      topics: ["ETF flows", "macro", "stablecoin flows", "market structure"],
      bannedWords: ["pump", "dump", "guaranteed"],
      samplePosts: [
        "Net flows were flat this week but the composition changed a lot. Chart below.",
        "Liquidity is the macro story. Everything else is commentary.",
      ],
      notes: "Newsletter account only posts the weekly issue and one teaser.",
    },
    pool: [
      "Weekly flows: inflows slowed but didn't reverse. Chart and notes in the thread.",
      "Funding rates are neutral for the first time in a month. Positioning looks cleaner.",
      "The dollar matters more to this market than most people would like to admit.",
      "New issue of the letter is out: where stablecoin supply is actually going.",
      "Volume is migrating, not disappearing. Breakdown by venue below.",
      "Quiet weeks are when market structure changes. Notes on what moved.",
    ],
  },
  {
    id: "c-dex",
    name: "Dex Moreno",
    color: "#d28e05",
    plan: "growth",
    contactEmail: "dex@example.com",
    notes: "Trading educator. Strict rule: no calls, education only. Three accounts.",
    accounts: [
      { id: "a-dexmoreno", handle: "dexmoreno", displayName: "Dex Moreno", followers: 66450 },
      { id: "a-dexlearns", handle: "dexlearns", displayName: "Dex Learns", followers: 15400 },
      { id: "a-dexclips", handle: "dexclips", displayName: "Dex Clips", followers: 4310 },
    ],
    voice: {
      tone: "Friendly teacher. Plain English, risk-first, uses examples.",
      topics: ["risk management", "position sizing", "trading psychology", "onchain safety"],
      bannedWords: ["buy now", "100x", "guaranteed", "can't lose", "gem"],
      samplePosts: [
        "Position size is the only part of a trade you fully control. Start there.",
        "If you can't explain why you're in a trade in one sentence, you're gambling.",
      ],
      notes: "Never name a token as a pick. One cashtag max (X API limit anyway).",
    },
    pool: [
      "Lesson: a stop loss is a decision you make while calm, for the version of you that won't be.",
      "Before you connect a wallet to anything new, check what you're signing. Thread with screenshots.",
      "Risk 1% per trade and a ten-loss streak costs you about 10%. Risk 10% and it costs you most of the account.",
      "The best traders I know journal their bad trades in more detail than their good ones.",
      "New lesson on the learning account: reading a chart without indicators.",
      "FOMO is information about you, not about the market.",
    ],
  },
  {
    id: "c-kestrel",
    name: "Kestrel Notes",
    color: "#e24d8b",
    plan: "core",
    contactEmail: "team@kestrel.example",
    notes: "Two-person research newsletter. Paused for December holidays from the 20th.",
    accounts: [{ id: "a-kestrel", handle: "kestrelnotes", displayName: "Kestrel Notes", followers: 9870 }],
    voice: {
      tone: "Thoughtful, long-form, cites sources.",
      topics: ["L2s", "governance", "tokenomics"],
      bannedWords: ["guaranteed", "moon"],
      samplePosts: ["Governance turnout fell again. Here's what the voters who stayed have in common."],
      notes: "",
    },
    pool: [
      "New issue: what happens to governance when nobody votes.",
      "Token unlock schedules, explained with one chart.",
      "We read every L2 fee proposal this quarter so you don't have to.",
      "Short thread on why fee switches keep stalling.",
    ],
  },
];

const MENTION_AUTHORS = [
  ["ledgerlark", "Lark"],
  ["blockbento", "Bento"],
  ["onchainowl", "Owl"],
  ["gasfeegrace", "Grace"],
  ["validatorvic", "Vic"],
  ["mintmarlo", "Marlo"],
  ["rollup_rhea", "Rhea"],
  ["satsandsoup", "Soup"],
  ["hashhazel", "Hazel"],
  ["pixelpriya", "Priya"],
];

const MENTION_TEXT = [
  "great breakdown, saving this",
  "what's your take on the new fee change?",
  "this aged well",
  "can you do a thread on this next week?",
  "disagree on point 3 but solid post",
  "is there a source for the chart?",
  "first time I've actually understood this, thanks",
  "would love an AMA on this topic",
  "how does this compare to last cycle?",
  "bookmarking for later",
];

export interface DemoData {
  clients: Client[];
  accounts: Account[];
  voices: VoiceProfile[];
  posts: Post[];
  approvals: Approval[];
  mentions: Mention[];
  metrics: MetricsDay[];
  tasks: ManualTask[];
  audit: AuditEntry[];
}

export function buildDemoData(now = new Date()): DemoData {
  const r = rng(424242);
  const created = new Date(now.getTime() - 90 * 864e5);
  const clients: Client[] = [];
  const accounts: Account[] = [];
  const voices: VoiceProfile[] = [];
  const posts: Post[] = [];
  const mentions: Mention[] = [];
  const metrics: MetricsDay[] = [];
  const tasks: ManualTask[] = [];
  const audit: AuditEntry[] = [];
  let postN = 0;

  for (const c of CLIENTS) {
    clients.push({
      id: c.id,
      name: c.name,
      handleHint: "@" + c.accounts[0].handle,
      contactEmail: c.contactEmail,
      color: c.color,
      plan: c.plan,
      status: "active",
      notes: c.notes,
      createdAt: iso(created),
    });
    voices.push({ clientId: c.id, ...c.voice, updatedAt: iso(created) });

    c.accounts.forEach((a, ai) => {
      const isPending = c.id === "c-kestrel" ? false : ai === c.accounts.length - 1 && c.accounts.length === 3 && c.id === "c-dex";
      accounts.push({
        id: a.id,
        clientId: c.id,
        xUserId: isPending ? null : String(1_000_000 + Math.floor(r() * 8_999_999)),
        handle: a.handle,
        displayName: a.displayName,
        status: isPending ? "pending" : "connected",
        hasToken: !isPending,
        tokenExpiresAt: isPending ? null : iso(new Date(now.getTime() + 90 * 60e3)),
        scopes: isPending ? [] : ["tweet.read", "tweet.write", "users.read", "offline.access"],
        consent: isPending
          ? {}
          : {
              scheduledPosts: true,
              readMentions: true,
              readMetrics: true,
              recordedAt: iso(created),
              recordedBy: "operator",
              note: "Signed service agreement v1; consent checklist reviewed on onboarding call.",
            },
        lastMentionsSyncAt: isPending ? null : iso(new Date(now.getTime() - 12 * 60e3)),
        lastMetricsSyncAt: isPending ? null : iso(new Date(now.getTime() - 5 * 3600e3)),
        isDemo: true,
        createdAt: iso(created),
      });

      // 35 days of metrics
      let followers = a.followers - Math.floor(a.followers * 0.04);
      for (let d = 34; d >= 0; d--) {
        const day = new Date(now.getTime() - d * 864e5);
        const postsToday = r() < 0.7 ? 1 + Math.floor(r() * 3) : 0;
        const base = a.followers * (0.08 + r() * 0.12);
        const impressions = Math.round(postsToday ? base * postsToday : base * 0.15);
        followers += Math.round((r() - 0.25) * a.followers * 0.003);
        metrics.push({
          accountId: a.id,
          day: dayStr(day),
          followers,
          posts: postsToday,
          impressions,
          likes: Math.round(impressions * (0.008 + r() * 0.01)),
          replies: Math.round(impressions * (0.001 + r() * 0.002)),
          reposts: Math.round(impressions * (0.001 + r() * 0.003)),
        });
      }

      // mentions
      if (!isPending) {
        const n = 2 + Math.floor(r() * 5);
        for (let i = 0; i < n; i++) {
          const [h, name] = MENTION_AUTHORS[Math.floor(r() * MENTION_AUTHORS.length)];
          const created = new Date(now.getTime() - r() * 3 * 864e5);
          mentions.push({
            id: `m-${a.id}-${i}`,
            accountId: a.id,
            xPostId: String(1_800_000_000_000_000_000n + BigInt(Math.floor(r() * 1e12))),
            authorHandle: h,
            authorName: name,
            text: `@${a.handle} ${MENTION_TEXT[Math.floor(r() * MENTION_TEXT.length)]}`,
            createdAt: iso(created),
            likeCount: Math.floor(r() * 40),
            replyCount: Math.floor(r() * 5),
            isRead: r() < 0.4,
          });
        }
      }
    });

    // posts: spread across -10 .. +14 days
    const connected = accounts.filter((a) => a.clientId === c.id && a.status === "connected");
    // Each pool line is used once: X forbids duplicate posts across accounts, so the demo never shows any.
    for (let i = 0; i < c.pool.length; i++) {
      const acc = connected[i % connected.length];
      const offsetDays = Math.floor(r() * 25) - 10;
      const hour = [8, 10, 13, 15, 17, 19][Math.floor(r() * 6)];
      const when = new Date(now);
      when.setUTCDate(when.getUTCDate() + offsetDays);
      when.setUTCHours(hour, r() < 0.5 ? 0 : 30, 0, 0);
      const text = c.pool[i];
      const isThread = text.toLowerCase().startsWith("thread") || text.includes("in the thread");
      const segments = isThread
        ? [text, "1/ Start with the mechanism, not the narrative.", "2/ Then look at who carries the risk.", "3/ That's it. Questions welcome below."]
        : [text];
      const past = when.getTime() < now.getTime();
      let status: Post["status"];
      let approvalStatus: Post["approvalStatus"];
      if (past) {
        status = r() < 0.94 ? "published" : "failed";
        approvalStatus = "approved";
      } else {
        const p = r();
        if (p < 0.45) [status, approvalStatus] = ["scheduled", "approved"];
        else if (p < 0.7) [status, approvalStatus] = ["in_review", "pending"];
        else if (p < 0.82) [status, approvalStatus] = ["changes_requested", "changes_requested"];
        else [status, approvalStatus] = ["draft", "none"];
      }
      const id = `p-${++postN}`;
      posts.push({
        id,
        clientId: c.id,
        accountId: acc.id,
        segments,
        status,
        approvalStatus,
        approvalNote: status === "changes_requested" ? "Can we make this less certain? Soften the second sentence." : null,
        approvedAt: approvalStatus === "approved" ? iso(new Date(when.getTime() - 2 * 864e5)) : null,
        scheduledAt: iso(when),
        publishedAt: status === "published" ? iso(when) : null,
        xPostIds: status === "published" ? segments.map((_, k) => String(1_850_000_000_000_000_000n + BigInt(postN * 10 + k))) : [],
        error: status === "failed" ? "X API 403: reply not permitted (thread segment 2). Finish manually." : null,
        version: 1,
        aiGenerated: r() < 0.5,
        createdAt: iso(new Date(when.getTime() - 4 * 864e5)),
        updatedAt: iso(new Date(when.getTime() - 3 * 864e5)),
      });
      if (status === "published") {
        audit.push({
          id: `au-${postN}`,
          at: iso(when),
          actor: "worker",
          action: "publish_ok",
          accountId: acc.id,
          postId: id,
          idempotencyKey: `post:${id}:v1:seg0`,
          detail: { dryRun: false },
        });
      }
      if (status === "failed") {
        tasks.push({
          id: `t-fail-${postN}`,
          accountId: acc.id,
          kind: "finish_thread",
          title: `Finish thread on @${acc.handle}: segment 2 was rejected by X`,
          url: `https://x.com/${acc.handle}`,
          source: "worker",
          status: "open",
          dueAt: iso(now),
          createdAt: iso(when),
        });
      }
    }
  }

  // Manual tasks derived from mentions and client requests
  const unread = mentions.filter((m) => !m.isRead).slice(0, 5);
  for (const m of unread) {
    const acc = accounts.find((a) => a.id === m.accountId)!;
    tasks.push({
      id: `t-${m.id}`,
      accountId: acc.id,
      kind: "reply",
      title: `Reply to @${m.authorHandle} from @${acc.handle}`,
      url: `https://x.com/intent/post?in_reply_to=${m.xPostId}`,
      source: "mention",
      status: "open",
      dueAt: iso(new Date(now.getTime() + 6 * 3600e3)),
      createdAt: m.createdAt,
    });
  }
  tasks.push(
    {
      id: "t-like-1",
      accountId: "a-theovance",
      kind: "like",
      title: "Like the studio's launch announcement (Theo asked)",
      url: "https://x.com/intent/like?tweet_id=1850000000000009999",
      source: "client",
      status: "open",
      dueAt: iso(new Date(now.getTime() + 2 * 3600e3)),
      createdAt: iso(new Date(now.getTime() - 3600e3)),
    },
    {
      id: "t-follow-1",
      accountId: "a-maraquill",
      kind: "follow",
      title: "Follow @ledgerlark (Mara met them at a conference)",
      url: "https://x.com/intent/follow?screen_name=ledgerlark",
      source: "client",
      status: "open",
      dueAt: null,
      createdAt: iso(new Date(now.getTime() - 5 * 3600e3)),
    },
    {
      id: "t-done-1",
      accountId: "a-junopark",
      kind: "repost",
      title: "Repost the conference panel clip Juno asked for",
      url: "https://x.com/intent/retweet?tweet_id=1850000000000004242",
      source: "client",
      status: "done",
      dueAt: null,
      createdAt: iso(new Date(now.getTime() - 2 * 864e5)),
      doneAt: iso(new Date(now.getTime() - 1.8 * 864e5)),
    },
  );

  const approvals: Approval[] = [];
  return { clients, accounts, voices, posts, approvals, mentions, metrics, tasks, audit };
}

/** Fixed demo approval token so the demo link is predictable. */
export const DEMO_APPROVAL_TOKEN = "demo-theo-approval";
