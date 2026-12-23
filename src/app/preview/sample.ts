import type { supabaseBrowser } from "@/lib/supabase/client";
import type { Geo, NameCard, PairView } from "@/lib/types";

export const ME = { id: "me", name: "Alex Example", email: "alex@example.com", avatar: null, voice: "" };
export const PAIR: PairView = { id: "pair", name: null, partner: { id: "sam", display_name: "Sam Sample", avatar_url: null }, invite: null };
export const GEOS: Geo[] = [
  { code: "ew", label: "England & Wales", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", sort: 1, first_year: 1996, last_year: 2024 },
  { code: "ie", label: "Ireland", flag: "🇮🇪", sort: 2, first_year: 1964, last_year: 2024 },
];

const name = (id: string, gender: NameCard["gender"], origin: string | null, pron: string | null, meaning: string | null, rank: number): NameCard => ({
  id, name: id, gender, origin, pron, meaning, say: null, curated: true, best_rank: rank, geos: ["ew"], short_forms: null,
  popularity: [{ geo: "ew", best: rank, best_year: 2016, latest: rank + 12, latest_year: 2024, trend: [[2000, rank + 80], [2008, rank + 30], [2016, rank], [2024, rank + 12]] }],
});
const NAMES = [
  name("Saoirse", "f", "Irish", "SEER-sha", "freedom", 64),
  name("Rowan", "u", "Irish", "ROH-un", "little red one", 88),
  name("Hamish", "m", "Scottish", "HAY-mish", "supplanter", 240),
  name("Persephone", "f", null, "per-SEF-uh-nee", null, 310),
  name("Rhys", "m", "Welsh", "REESS", "ardour", 71),
  name("Edith", "f", "English", "EE-dith", "prosperous in battle", 92),
];
const [saoirse, rowan, hamish, , rhys, edith] = NAMES;
const PREFS = { genders: ["f", "m", "u"], include_curated: true, origins: null, geos: null, max_rank: 500, year_from: 1995, shortens: null, final_min: 4 };

/** Just enough of the database client for the app to run on sample data. Nothing is saved. `unseen`: matches made while away. */
export function sampleClient({ empty = false, unseen = 0 } = {}) {
  let matched: ((p: object) => void) | undefined;
  const tables: Record<string, unknown[]> = {
    member_prefs: [{ ...PREFS, user_id: "me" }, { ...PREFS, user_id: "sam", genders: ["f"], max_rank: 100 }],
    swipes: empty ? [] : [edith, saoirse, rowan, hamish, rhys].map((names) => ({ names })),
    matches: empty ? [] : [saoirse, rowan, hamish, rhys].map((names) => ({ names })),
    match_views: [saoirse, rowan, hamish, rhys].slice(unseen).map((n) => ({ name_id: n.id })),
    ratings: empty ? [] : [["me", rowan, 5], ["sam", rowan, 4], ["me", rhys, 4], ["sam", rhys, 4], ["sam", hamish, 3]].map(([user_id, n, stars]) => ({ user_id, name_id: (n as NameCard).id, stars })),
  };
  const query = (rows: unknown[]) => {
    const q: object = new Proxy({}, {
      get: (_, key) => {
        if (key === "then") return (done: (r: object) => void) => Promise.resolve({ data: rows, error: null }).then(done);
        if (key === "single") return () => Promise.resolve({ data: NAMES[0], error: null });
        // the first like in the preview is always a match, so the moment can be seen
        if (key === "upsert") return (row: { liked?: boolean; name_id: string }) => {
          if (row.liked) setTimeout(() => matched?.({ new: { name_id: row.name_id } }), 500);
          return q;
        };
        return () => q;
      },
    });
    return q;
  };
  const channel = {
    on: (_: string, f: { event: string; table: string }, run: (p: object) => void) => {
      if (f.table === "matches" && f.event === "INSERT") matched = run;
      return channel;
    },
    subscribe: () => channel,
  };
  return {
    from: (table: string) => query(tables[table] ?? []),
    rpc: (fn: string) => query(fn === "get_deck" && !empty ? NAMES.map((n, i) => ({ ...n, remaining: 1284, rec: i === 1 ? { by: "sam", note: "My gran's favourite tree" } : null })) : fn === "name_popularity" ? NAMES.flatMap((n) => n.popularity.map((p) => ({ ...p, name_id: n.id }))) : []),
    channel: () => channel,
    removeChannel: () => {},
  } as unknown as ReturnType<typeof supabaseBrowser>;
}
