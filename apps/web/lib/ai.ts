import "server-only";
import { env } from "@/lib/env";
import type { VoiceProfile } from "@/lib/types";
import { cashtags, weightedLength } from "@/lib/compose";

export interface DraftRequest {
  clientName: string;
  handle: string;
  voice: VoiceProfile | null;
  brief: string;
  count: number;
  thread: boolean;
}
export interface DraftResult {
  drafts: string[][]; // each draft is a list of segments
  source: "anthropic" | "demo";
  model?: string;
  note?: string;
}

function systemPrompt(r: DraftRequest): string {
  const v = r.voice;
  return [
    `You draft X (Twitter) posts for ${r.clientName} (@${r.handle}), a real person who has hired an operator to manage their account and approves every post before it goes out.`,
    `Write in their voice, as them, in first person where natural. Do not imitate anyone else.`,
    v?.tone ? `Tone: ${v.tone}` : "",
    v?.topics.length ? `Topics they cover: ${v.topics.join(", ")}.` : "",
    v?.bannedWords.length ? `Never use these words or phrases: ${v.bannedWords.join(", ")}.` : "",
    v?.notes ? `Client rules: ${v.notes}` : "",
    v?.samplePosts.length ? `Examples of their real posts:\n${v.samplePosts.map((s) => `- ${s}`).join("\n")}` : "",
    `Hard rules:`,
    `- Each post at most 270 characters.`,
    `- At most one cashtag ($TICKER) per post; prefer none.`,
    `- No price predictions, no "guaranteed" returns, no calls to buy. No engagement bait ("like and repost", "follow for more").`,
    `- No hashtags unless the examples use them. No emoji unless the examples use them.`,
    `- Do not mention or tag other accounts unless the brief names them.`,
    `- Original content only. Never write something meant to be posted on several accounts.`,
    `Return ONLY JSON: {"drafts": [["segment 1", "segment 2?"], ...]}. ${r.thread ? "Each draft is a thread of 3-6 segments." : "Each draft is a single segment."}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function draftPosts(r: DraftRequest): Promise<DraftResult> {
  if (!env.anthropicKey) return demoDrafts(r, "Demo drafts: set ANTHROPIC_API_KEY for real AI drafting.");
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: env.anthropicModel,
        max_tokens: 2000,
        system: systemPrompt(r),
        messages: [{ role: "user", content: `Brief: ${r.brief || "Something timely and useful for their audience."}\nWrite ${r.count} distinct drafts.` }],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) {
      const text = await res.text();
      return demoDrafts(r, `Anthropic API returned ${res.status}. Showing demo drafts. ${text.slice(0, 160)}`);
    }
    const json = (await res.json()) as { content: { type: string; text?: string }[] };
    const text = json.content.filter((c) => c.type === "text").map((c) => c.text).join("");
    const match = text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : text) as { drafts: (string | string[])[] };
    const drafts = parsed.drafts
      .map((d) => (Array.isArray(d) ? d : [d]).map((s) => String(s).trim()).filter(Boolean))
      .filter((d) => d.length > 0)
      .slice(0, r.count);
    return { drafts, source: "anthropic", model: env.anthropicModel };
  } catch (e) {
    return demoDrafts(r, `AI drafting failed (${(e as Error).message}). Showing demo drafts.`);
  }
}

/** Deterministic, offline drafts built from the voice profile. Clearly labelled as demo. */
function demoDrafts(r: DraftRequest, note: string): DraftResult {
  const topics = r.voice?.topics.length ? r.voice.topics : ["the market this week"];
  const brief = r.brief.trim() || topics[0];
  const openers = [
    `Quick thought on ${brief}:`,
    `Something I keep coming back to with ${brief}.`,
    `Most takes on ${brief} skip the boring part. The boring part is the point.`,
    `Three things I'd check before forming a view on ${brief}.`,
    `Notes from this week on ${brief}.`,
  ];
  const bodies = [
    "Start with who carries the risk, then look at who gets paid for it.",
    "The data is clearer than the narrative. It usually is.",
    "Slow down, read the source, then decide.",
    `It connects to ${topics[1] ?? topics[0]} more than people think.`,
  ];
  const drafts: string[][] = [];
  for (let i = 0; i < r.count; i++) {
    const head = `${openers[i % openers.length]} ${bodies[i % bodies.length]}`.slice(0, 270);
    if (r.thread) {
      drafts.push([
        head,
        `1/ The setup: what changed with ${brief} and why it matters now.`,
        `2/ The part most people miss: ${bodies[(i + 1) % bodies.length].toLowerCase()}`,
        `3/ What I'm watching next. Questions welcome.`,
      ]);
    } else drafts.push([head]);
  }
  return { drafts: drafts.map((d) => d.filter((s) => weightedLength(s) <= 280 && cashtags(s).length <= 1)), source: "demo", note };
}
