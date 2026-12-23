import { rangeOf, type Metric, type RangeKey, type UsageReport } from "@/lib/usage";

const NAMES = ["Alex Example", "Sam Sample", "Priya Placeholder", null, "Maximiliana Featherstonehaugh-Example", "Jo", "Morgan Mockup", "Robin Testcase", "Charlie Dummy"];

/** Made-up numbers in the shape of `usage_report`. The same every time, so designs can be compared. */
export function sampleUsage(range: RangeKey, empty = false): UsageReport {
  const span = rangeOf(range).days ?? 26 * 7;
  const step = range === "all" ? 7 : 1;
  const end = Date.UTC(2026, 11, 21);
  const iso = (daysAgo: number) => new Date(end - daysAgo * 864e5).toISOString().slice(0, 10);
  const days = Array.from({ length: span / step }, (_, i) => iso(span - step - i * step));
  const wobble = (i: number, k: number) => (Math.sin(i * 1.7 + k) + Math.sin(i * 0.9 + k * 2.3) + 2) / 4;
  const metric = (k: number, size: number, before: number) => {
    const series = days.map((_, i) => (empty ? 0 : Math.round(size * step * (0.35 + (0.65 * i) / days.length) * wobble(i, k))));
    const now = series.reduce((a, b) => a + b, 0);
    return { now, before: range === "all" ? null : Math.round(now * before), series };
  };
  const metrics: Record<Metric, ReturnType<typeof metric>> = {
    active: metric(1, 14, 0), joined: metric(2, 5, 0.7), swipes: metric(3, 640, 0.8), matches: metric(4, 22, 1.1), ratings: metric(5, 15, 0.9), recommendations: metric(6, 2, 1),
  };
  metrics.active.now = empty ? 0 : 86; // people, so not the sum of the days
  if (metrics.active.before !== null) metrics.active.before = empty ? 0 : 61;
  const totals = { members: empty ? 0 : 214, pairs: empty ? 0 : 88 };
  const base = { from: days[0], to: days[days.length - 1], bucket: step === 7 ? ("week" as const) : ("day" as const), min_people: 5, totals, metrics, days };
  if (empty)
    return {
      ...base,
      journey: { joined: 0, set_up: 0, swiped: 0, paired: 0, matched: 0, rated: 0 },
      names_flow: { swiped: 0, liked: 0, matched: 0, rated: 0 },
      accounts: [],
      invites: { sent: 0, accepted: 0, matched: 0, rated: 0, declined: 0, expired: 0, waiting: 0, median_hours: null },
      loved: [], passed: [], clock: [], cohorts: [],
    };
  const joined = metrics.joined.now;
  const swipes = Math.round(metrics.swipes.now * 0.7); // both people swipe some of the same names
  const of = (part: number) => Math.round(joined * part);
  return {
    ...base,
    journey: { joined, set_up: of(0.9), swiped: of(0.84), paired: of(0.64), matched: of(0.57), rated: of(0.36) },
    names_flow: { swiped: swipes, liked: Math.round(swipes * 0.38), matched: metrics.matches.now, rated: metrics.ratings.now },
    accounts: NAMES.map((name, i) => ({ name, joined: iso(i * 3) })),
    invites: { sent: 44, accepted: 29, matched: 24, rated: 13, declined: 2, expired: 5, waiting: 8, median_hours: 5.4 },
    loved: [
      { name: "Rowan", gender: "u", people: 31, likes: 25 }, { name: "Edith", gender: "f", people: 27, likes: 21 }, { name: "Persephone", gender: "f", people: 12, likes: 9 },
      { name: "Rhys", gender: "m", people: 22, likes: 15 }, { name: "Saoirse", gender: "f", people: 34, likes: 21 }, { name: "Hamish", gender: "m", people: 19, likes: 11 },
    ],
    passed: [{ name: "Nigel", gender: "m", people: 23, likes: 1 }, { name: "Gertrude", gender: "f", people: 18, likes: 1 }, { name: "Clive", gender: "m", people: 20, likes: 2 }],
    clock: Array.from({ length: 168 }, (_, i): [number, number, number] => {
      const h = i % 24, d = Math.floor(i / 24);
      return [d + 1, h, Math.round(60 * Math.exp(-((h - 20.5) ** 2) / 8) * (d > 4 ? 1.3 : 1) + 14 * Math.exp(-((h - 12) ** 2) / 10) * wobble(i, 1))];
    }).filter(([, , n]) => n),
    cohorts: [9, 7, 12, 8, 6, 10, 4, 5].map((size, w) => ({
      week: iso(w * 7), size,
      back: [0.7, 0.55, 0.4, 0.35].map((p, k) => (w < k + 2 ? null : Math.round(size * p * (0.7 + 0.5 * wobble(w, k))))),
    })),
  };
}
