import type { MetricsDay } from "@/lib/types";
import type { Point } from "@/components/charts";

export interface Summary {
  impressions: number;
  likes: number;
  replies: number;
  reposts: number;
  posts: number;
  followersStart: number;
  followersEnd: number;
  engagementRate: number;
}

export function summarise(rows: MetricsDay[]): Summary {
  const byAcc = new Map<string, MetricsDay[]>();
  for (const r of rows) byAcc.set(r.accountId, [...(byAcc.get(r.accountId) ?? []), r]);
  let fs = 0;
  let fe = 0;
  for (const list of byAcc.values()) {
    list.sort((a, b) => a.day.localeCompare(b.day));
    fs += list[0].followers;
    fe += list[list.length - 1].followers;
  }
  const s = rows.reduce(
    (a, r) => ({
      impressions: a.impressions + r.impressions,
      likes: a.likes + r.likes,
      replies: a.replies + r.replies,
      reposts: a.reposts + r.reposts,
      posts: a.posts + r.posts,
    }),
    { impressions: 0, likes: 0, replies: 0, reposts: 0, posts: 0 },
  );
  const eng = s.likes + s.replies + s.reposts;
  return { ...s, followersStart: fs, followersEnd: fe, engagementRate: s.impressions ? eng / s.impressions : 0 };
}

/** Sum a metric per day across accounts. */
export function dailySeries(rows: MetricsDay[], key: keyof Omit<MetricsDay, "accountId" | "day">): Point[] {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.day, (m.get(r.day) ?? 0) + r[key]);
  return [...m.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([day, value]) => ({
      label: new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      value,
    }));
}

export const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
