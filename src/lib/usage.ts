/** What `usage_report` returns (supabase/migrations/20261223000005_usage_funnels.sql). Totals, and account names with no activity attached. */
export type Metric = "active" | "joined" | "swipes" | "matches" | "ratings" | "recommendations";
export type NameVotes = { name: string; gender: "f" | "m" | "u"; people: number; likes: number };
export type UsageReport = {
  from: string;
  to: string;
  bucket: "day" | "week";
  min_people: number;
  totals: { members: number; pairs: number };
  metrics: Record<Metric, { now: number; before: number | null; series: number[] }>;
  days: string[];
  /** Each step counts only people who did all the ones before. */
  journey: Record<"joined" | "set_up" | "swiped" | "paired" | "matched" | "rated", number>;
  /** Names swiped in a pair, counted once per pair. */
  names_flow: Record<"swiped" | "liked" | "matched" | "rated", number>;
  /** Newest first, at most 500. */
  accounts: { name: string | null; joined: string }[];
  invites: Record<"sent" | "accepted" | "matched" | "rated" | "declined" | "expired" | "waiting", number> & { median_hours: number | null };
  loved: NameVotes[];
  passed: NameVotes[];
  /** [weekday from Monday = 1, hour, swipes] */
  clock: [number, number, number][];
  /** `back[i]`: how many returned i + 1 weeks after joining; null while it's too soon to say */
  cohorts: { week: string; size: number; back: (number | null)[] }[];
};

export const RANGES = [
  { key: "7", days: 7, label: "7 days" },
  { key: "30", days: 30, label: "30 days" },
  { key: "90", days: 90, label: "90 days" },
  { key: "all", days: null, label: "All time" },
] as const;
export type RangeKey = (typeof RANGES)[number]["key"];
export const rangeOf = (v: unknown) => RANGES.find((r) => r.key === v) ?? RANGES[1];
