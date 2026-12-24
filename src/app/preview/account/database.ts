import type { supabaseBrowser } from "@/lib/supabase/client";
import { DEFAULT_PREFS } from "@/lib/filters";
import type { Gender, Geo, PairView, Popularity, Prefs } from "@/lib/types";
import type { SampleName } from "./names";

/**
 * A pretend database for the test account at /preview/account. It keeps the rules the real one has in
 * supabase/migrations (matches follow likes, the deck follows filters), in this browser only.
 */

type Row = Record<string, unknown>;
type Tables = Record<"profiles" | "pairs" | "pair_members" | "invites" | "member_prefs" | "swipes" | "matches" | "match_views" | "ratings" | "suggestions" | "picks" | "names", Row[]>;
type Table = keyof Tables;
type Event = "INSERT" | "UPDATE" | "DELETE";
type Listener = { event: Event; table: string; pair?: string; run: (p: object) => void };
type Result = { data: unknown; error: { message: string } | null };

export const ME = "alex";
export const SAM = "sam";
const STORE = "namesake-test-account";
const FIRST_YEAR = 1996;
const LAST_YEAR = 2024;

export const GEOS: Geo[] = [
  { code: "ew", label: "England & Wales", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿" },
  { code: "sc", label: "Scotland", flag: "🏴󠁧󠁢󠁳󠁣󠁴󠁿" },
  { code: "ie", label: "Ireland", flag: "🇮🇪" },
  { code: "us", label: "United States", flag: "🇺🇸" },
  { code: "fr", label: "France", flag: "🇫🇷" },
].map((g, i) => ({ ...g, sort: i, first_year: FIRST_YEAR, last_year: LAST_YEAR }));

const KEYS: Partial<Record<Table, string[]>> = {
  member_prefs: ["pair_id", "user_id"],
  swipes: ["pair_id", "user_id", "name_id"],
  match_views: ["pair_id", "user_id", "name_id"],
  ratings: ["pair_id", "user_id", "name_id"],
};

/** 0 to 1, always the same for the same text, so names keep their popularity between visits. */
function chance(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Made-up ranks by year for one name, in about half the places. */
const sampleStats = (id: string) =>
  GEOS.filter((g) => chance(`${id} in ${g.code}`) < 0.5).map((g) => {
    const best = 3 + Math.round(chance(`${id} best ${g.code}`) ** 1.6 * 900);
    const peak = FIRST_YEAR + Math.round(chance(`${id} peak ${g.code}`) * 7) * 4;
    const trend: [number, number][] = [];
    for (let y = FIRST_YEAR; y <= LAST_YEAR; y += 4) trend.push([y, Math.round(best * (1 + Math.abs(y - peak) / 20))]);
    return { geo: g.code, trend };
  });
const popularity = ({ geo, trend }: { geo: string; trend: [number, number][] }): Popularity => {
  const [best_year, best] = trend.reduce((a, b) => (b[1] < a[1] ? b : a));
  const [latest_year, latest] = trend[trend.length - 1];
  return { geo, best, best_year, latest, latest_year, trend };
};

const blank = (): Tables => ({
  profiles: [
    { id: ME, display_name: "Alex Example", email: "alex@example.com", avatar_url: null, voice: "", active_pair_id: null },
    { id: SAM, display_name: "Sam Sample", email: "sam@example.com", avatar_url: null, voice: "", active_pair_id: "sams-pair" },
  ],
  pairs: [{ id: "sams-pair", name: null }],
  pair_members: [{ pair_id: "sams-pair", user_id: SAM }],
  invites: [{ token: "from-sam", pair_id: "sams-pair", inviter_id: SAM, invitee_name: "Alex", invitee_email: "alex@example.com", accepted: false, declined: false }],
  member_prefs: [{ ...DEFAULT_PREFS, pair_id: "sams-pair", user_id: SAM, genders: ["f", "u"], max_rank: 100 }],
  swipes: [], matches: [], match_views: [], ratings: [], suggestions: [], picks: [], names: [],
});

export type TestDatabase = ReturnType<typeof testDatabase>;

export function testDatabase(collection: SampleName[]) {
  const stats = new Map(collection.map((n) => [n.id, sampleStats(n.id)]));
  const shared: Row[] = collection.map((n) => {
    const own = stats.get(n.id)!;
    return { ...n, curated: true, bespoke: false, geos: own.map((s) => s.geo), best_rank: own.length ? Math.min(...own.map((s) => popularity(s).best)) : null };
  });
  let t = blank();
  let version = 0;
  let clock = 0;
  const listeners = new Set<Listener[]>();
  const watchers = new Set<() => void>();

  const changed = () => {
    version++;
    try {
      localStorage.setItem(STORE, JSON.stringify(t));
    } catch {} // private browsing: it lasts until the page is reloaded
    watchers.forEach((w) => w());
  };
  const now = () => new Date((clock = Math.max(clock + 1, Date.now()))).toISOString();
  const id = () => Math.random().toString(36).slice(2, 10);
  const names = () => [...shared, ...t.names];
  const nameOf = (nameId: unknown) => names().find((n) => n.id === nameId);
  const same = (a: Row, b: Row, keys = Object.keys(b)) => keys.every((k) => a[k] === b[k]);
  const membersOf = (pair: unknown) => t.pair_members.filter((m) => m.pair_id === pair).map((m) => m.user_id as string);

  /** Tells the app about a change, a moment later, like the live connection does. */
  const emit = (event: Event, table: Table, row: Row) => {
    const open = [...listeners]; // a screen opened after the change has already loaded it
    setTimeout(() => {
      for (const l of open.filter((o) => listeners.has(o)).flat())
        if (l.event === event && l.table === table && (!l.pair || l.pair === row.pair_id)) l.run(event === "DELETE" ? { old: row } : { new: row });
    }, 250);
  };

  const drop = (table: Table, gone: (r: Row) => boolean) => {
    const out = t[table].filter(gone);
    t[table] = t[table].filter((r) => !gone(r));
    out.forEach((r) => emit("DELETE", table, r));
    if (table === "swipes") out.forEach((r) => syncMatch(r.pair_id, r.name_id));
  };
  const put = (table: Table, row: Row) => {
    const at = KEYS[table] ? t[table].findIndex((r) => same(r, row, KEYS[table])) : -1;
    const next = { ...t[table][at], ...row };
    if (table === "swipes" || at < 0) next.created_at = now();
    t[table] = at < 0 ? [...t[table], next] : t[table].map((r, i) => (i === at ? next : r));
    emit(at < 0 ? "INSERT" : "UPDATE", table, next);
    if (table === "swipes") syncMatch(row.pair_id, row.name_id);
  };

  /** A name is a match while both members like it. */
  function syncMatch(pair_id: unknown, name_id: unknown) {
    const key = { pair_id, name_id };
    const is = t.matches.some((m) => same(m, key));
    const should = membersOf(pair_id).length === 2 && t.swipes.filter((s) => same(s, key) && s.liked).length === 2;
    if (should && !is) put("matches", { ...key, matched_at: now() });
    if (!should && is) for (const table of ["matches", "ratings", "match_views"] as const) drop(table, (r) => same(r, key));
  }

  const join = (pair_id: string, user_id: string) => {
    if (membersOf(pair_id).includes(user_id)) return;
    put("pair_members", { pair_id, user_id });
    if (!t.member_prefs.some((p) => same(p, { pair_id, user_id }))) put("member_prefs", { ...DEFAULT_PREFS, pair_id, user_id });
    for (const s of t.swipes.filter((r) => r.pair_id === pair_id)) syncMatch(pair_id, s.name_id);
  };
  const swipe = (pair_id: string, user_id: string, name_id: unknown, liked: boolean) => put("swipes", { pair_id, user_id, name_id, liked });
  const swiped = (pair_id: string, user_id: string, name_id: unknown) => t.swipes.find((s) => same(s, { pair_id, user_id, name_id }));
  const prefsOf = (pair_id: string, user_id: string) => ({ ...DEFAULT_PREFS, ...t.member_prefs.find((p) => same(p, { pair_id, user_id })) }) as Prefs;
  const setActive = (pair_id: string | null) => (t.profiles = t.profiles.map((p) => (p.id === ME ? { ...p, active_pair_id: pair_id } : p)));

  const fits = (n: Row, p: Prefs) =>
    p.genders.includes(n.gender as Gender) &&
    (p.shortens === null || n.shortens === p.shortens) &&
    ((p.include_curated && (!p.origins || p.origins.includes(n.origin as string))) ||
      (stats.get(n.id as string) ?? []).some((s) => (!p.geos || p.geos.includes(s.geo)) && s.trend.some(([y, rank]) => y >= p.year_from && rank <= p.max_rank)));

  function deck(pair: string, limit: number, exclude: string[]) {
    const p = prefsOf(pair, ME);
    const dealt = names().flatMap((n) => {
      const tip = t.suggestions.find((s) => same(s, { pair_id: pair, name_id: n.id }));
      const mine = swiped(pair, ME, n.id);
      if (exclude.includes(n.id as string) || (!tip && (n.bespoke || !fits(n, p)))) return [];
      if (mine && (!tip || mine.liked || (mine.created_at as string) >= (tip.created_at as string))) return [];
      return [{ n, tip, order: (tip ? 0 : 1) + Math.random() * (swiped(pair, SAM, n.id)?.liked ? 0.35 : 0.999) }];
    });
    return dealt.sort((a, b) => a.order - b.order).slice(0, limit).map(({ n, tip }) => ({
      ...n,
      ...(tip && { gender: tip.gender, origin: tip.origin ?? n.origin, pron: tip.pron ?? n.pron, meaning: tip.meaning ?? n.meaning }),
      popularity: (stats.get(n.id as string) ?? [])
        .filter((s) => !p.geos || p.geos.includes(s.geo))
        .flatMap((s) => {
          const trend = s.trend.filter(([y]) => y >= p.year_from);
          return trend.length ? [popularity({ ...s, trend })] : [];
        })
        .sort((a, b) => a.best - b.best),
      remaining: dealt.length,
      rec: tip ? { by: tip.added_by, note: tip.note } : null,
    }));
  }

  function recommend(pair_id: string, user_id: string, name_id: string, details: Row) {
    put("suggestions", { pair_id, name_id, added_by: user_id, ...details });
    swipe(pair_id, user_id, name_id, true);
  }
  const taken = (pair: string, name: unknown) => t.suggestions.some((s) => s.pair_id === pair && String(nameOf(s.name_id)?.name).toLowerCase() === String(name).toLowerCase());

  const functions: Record<string, (a: Record<string, never>) => unknown> = {
    get_deck: ({ p_pair, p_limit, p_exclude }) => deck(p_pair, p_limit, p_exclude),
    name_popularity: ({ p_ids }) =>
      (p_ids as string[]).flatMap((name_id) => (stats.get(name_id) ?? []).map((s) => ({ ...popularity(s), trend: undefined, name_id }))),
    create_pair: ({ p_name }) => {
      const pair = id();
      put("pairs", { id: pair, name: p_name });
      join(pair, ME);
      setActive(pair);
      return pair;
    },
    create_invite: ({ p_pair, p_email, p_name }) => {
      const token = id();
      drop("invites", (i) => i.pair_id === p_pair && !i.accepted);
      put("invites", { token, pair_id: p_pair, inviter_id: ME, invitee_name: p_name ?? null, invitee_email: p_email ?? null, accepted: false, declined: false });
      return token;
    },
    accept_invite: ({ p_token }) => {
      const inv = t.invites.find((i) => i.token === p_token);
      if (!inv || inv.inviter_id === ME) throw new Error("invite not found");
      inv.accepted = true;
      join(inv.pair_id as string, ME);
      setActive(inv.pair_id as string);
      return inv.pair_id;
    },
    decline_invite: ({ p_token }) => {
      t.invites = t.invites.map((i) => (i.token === p_token ? { ...i, declined: true } : i));
    },
    reset_my_swipes: ({ p_pair, p_keep_likes }) => {
      drop("swipes", (s) => same(s, { pair_id: p_pair, user_id: ME }) && (!p_keep_likes || !s.liked));
      if (!p_keep_likes) drop("ratings", (r) => same(r, { pair_id: p_pair, user_id: ME }));
    },
    reset_my_ratings: ({ p_pair }) => drop("ratings", (r) => same(r, { pair_id: p_pair, user_id: ME })),
    leave_pair: ({ p_pair }) => {
      for (const table of ["swipes", "ratings", "member_prefs", "pair_members"] as const) drop(table, (r) => same(r, { pair_id: p_pair, user_id: ME }));
      drop("matches", (m) => m.pair_id === p_pair);
      setActive((t.pair_members.find((m) => m.user_id === ME)?.pair_id as string) ?? null);
    },
    // stands in for /api/lookup, which needs a real sign-in
    lookup_name: ({ p_name }) => {
      const known = shared.find((n) => n.id === String(p_name).toLowerCase());
      const name = known?.name ?? String(p_name).replace(/^\p{L}/u, (c) => c.toUpperCase());
      return {
        name,
        known: known ? { ...known, popularity: (stats.get(known.id as string) ?? []).map(popularity) } : null,
        draft: { gender: known?.gender ?? null, origin: known?.origin ?? null, pron: known?.pron ?? null, meaning: known?.meaning ?? null, sources: [], failed: false },
      };
    },
    recommend_name: ({ p_pair, p_name, p_gender, p_origin, p_pron, p_meaning, p_note }) => {
      if (taken(p_pair, p_name)) throw new Error(`${p_name} is already a recommendation in this deck`);
      let name_id = names().find((n) => String(n.name).toLowerCase() === String(p_name).toLowerCase())?.id as string | undefined;
      if (!name_id) {
        name_id = `own:${id()}`;
        put("names", { id: name_id, name: p_name, gender: p_gender, origin: null, pron: null, meaning: null, say: null, curated: false, bespoke: true, best_rank: null, geos: [], short_forms: null });
      }
      const details = { gender: p_gender, origin: p_origin || null, pron: p_pron || null, meaning: p_meaning || null, note: p_note || null };
      t.picks = t.picks.filter((p) => p.name_id !== name_id);
      put("picks", { user_id: ME, name_id, ...details });
      recommend(p_pair, ME, name_id, details);
      return name_id;
    },
    reuse_picks: ({ p_pair, p_names }) => {
      const add = t.picks.filter((p) => (p_names as string[]).includes(p.name_id as string) && !taken(p_pair, nameOf(p.name_id)?.name));
      for (const { gender, origin, pron, meaning, note, name_id } of add) recommend(p_pair, ME, name_id as string, { gender, origin, pron, meaning, note });
      return add.length;
    },
    withdraw_pick: ({ p_pair, p_name }) => {
      drop("suggestions", (s) => same(s, { pair_id: p_pair, name_id: p_name, added_by: ME }));
      drop("swipes", (s) => same(s, { pair_id: p_pair, name_id: p_name, user_id: ME }));
    },
  };
  const rpc = async (fn: string, args: object): Promise<Result> => {
    await new Promise((r) => setTimeout(r, 200));
    try {
      const data = functions[fn](args as never) ?? null;
      if (!["get_deck", "name_popularity", "lookup_name"].includes(fn)) changed();
      return { data, error: null };
    } catch (e) {
      return { data: null, error: { message: (e as Error).message } };
    }
  };

  /** The parts of the query builder the app uses. */
  function from(table: Table) {
    const tests: ((r: Row) => boolean)[] = [];
    let act: (() => void) | null = null;
    let sort: ((a: Row, b: Row) => number) | null = null;
    let one = false;
    const hit = (r: Row) => tests.every((f) => f(r));
    const run = async (): Promise<Result> => {
      await new Promise((r) => setTimeout(r, 120));
      if (act) {
        act();
        changed();
        return { data: null, error: null };
      }
      const rows = (table === "names" ? names() : t[table]).filter(hit).map((r) => (r.name_id ? { ...r, names: nameOf(r.name_id) } : { ...r }));
      if (sort) rows.sort(sort);
      return { data: one ? (rows[0] ?? null) : rows, error: null };
    };
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q),
      match: (m: Row) => (tests.push((r) => same(r, m)), q),
      order: (k: string, { ascending = true } = {}) => ((sort = (a, b) => String(a[k]).localeCompare(String(b[k])) * (ascending ? 1 : -1)), q),
      single: () => ((one = true), q),
      upsert: (rows: Row | Row[]) => ((act = () => [rows].flat().forEach((r) => put(table, r))), q),
      delete: () => ((act = () => drop(table, hit)), q),
      update: (change: Row) => (
        (act = () => {
          const rows = t[table].filter(hit);
          if (KEYS[table]) rows.forEach((r) => put(table, { ...r, ...change }));
          else t[table] = t[table].map((r) => (hit(r) ? { ...r, ...change } : r));
        }), q
      ),
      then: (ok: (r: Result) => unknown, bad?: (e: unknown) => unknown) => run().then(ok, bad),
    };
    return q;
  }

  const channel = () => {
    const own: Listener[] = [];
    const ch = {
      own,
      on: (_: string, f: { event: Event; table: string; filter?: string }, run: Listener["run"]) => (own.push({ event: f.event, table: f.table, pair: f.filter?.split("eq.")[1], run }), ch),
      subscribe: () => (listeners.add(own), ch),
    };
    return ch;
  };
  const client = { from, rpc, channel, removeChannel: (ch: { own: Listener[] }) => listeners.delete(ch.own) } as unknown as ReturnType<typeof supabaseBrowser>;

  // ---------------------------------------------------------- reading the account
  const me = () => {
    const p = t.profiles.find((r) => r.id === ME)!;
    return { id: ME, name: p.display_name as string, email: p.email as string, avatar: null, voice: p.voice as string };
  };
  const activeId = () => t.profiles.find((r) => r.id === ME)!.active_pair_id as string | null;
  const pairs = (): PairView[] =>
    t.pair_members.filter((m) => m.user_id === ME).map(({ pair_id }) => {
      const partner = membersOf(pair_id).includes(SAM) ? { id: SAM, display_name: "Sam Sample", avatar_url: null } : null;
      const inv = t.invites.find((i) => i.pair_id === pair_id && !i.accepted);
      return {
        id: pair_id as string,
        name: (t.pairs.find((p) => p.id === pair_id)?.name as string) ?? null,
        partner,
        invite: partner || !inv ? null : { token: inv.token as string, invitee_name: inv.invitee_name as string | null, invitee_email: inv.invitee_email as string | null },
      };
    });
  const pairStats = () =>
    Object.fromEntries(pairs().map(({ id: pair_id }) => {
      const mine = t.swipes.filter((s) => same(s, { pair_id, user_id: ME }));
      return [pair_id, { swipes: mine.length, likes: mine.filter((s) => s.liked).length, ratings: t.ratings.filter((r) => same(r, { pair_id, user_id: ME })).length }];
    }));
  const invites = () => t.invites.filter((i) => i.inviter_id === SAM && !i.accepted && !i.declined).map((i) => ({ token: i.token as string, inviter_name: "Sam Sample", inviter_avatar: null }));

  // ---------------------------------------------------------- what Sam does. Each says why if it can't.
  /** Sam likes about a third of the collection, so some of Alex's likes match and others are left for later. */
  const samBrowses = (pair: string) =>
    shared.filter((n) => chance(`sam likes ${n.id}`) < 0.35 && !swiped(pair, SAM, n.id)).forEach((n) => swipe(pair, SAM, n.id, true));

  const withSam = (what: (pair: string) => string | void) => () => {
    const pair = activeId();
    if (!pair || !membersOf(pair).includes(SAM)) return "Sam isn’t in this pair yet. Choose “Sam joins” first.";
    const problem = what(pair);
    changed();
    return problem || null;
  };
  const sam = {
    join: () => {
      const pair = activeId();
      if (!pair) return "Finish onboarding first.";
      if (membersOf(pair).includes(SAM)) return "Sam is already in this pair.";
      t.invites = t.invites.map((i) => (i.pair_id === pair ? { ...i, accepted: true } : i));
      join(pair, SAM);
      samBrowses(pair);
      changed();
      return null;
    },
    like: (count: number) =>
      withSam((pair) => {
        const open = t.swipes.filter((s) => same(s, { pair_id: pair, user_id: ME, liked: true }) && !swiped(pair, SAM, s.name_id)?.liked);
        if (open.length < count) return `Like ${count - open.length} more ${count - open.length === 1 ? "name" : "names"} that Sam hasn’t matched first.`;
        open.slice(-count).forEach((s) => swipe(pair, SAM, s.name_id, true));
      })(),
    /** Makes a match whatever state the account is in, pairing up first if need be. False if the app must be reopened to show it. */
    match: () => {
      if (!activeId()) {
        t.invites[0].accepted = true;
        join("sams-pair", ME);
        setActive("sams-pair");
      }
      const pair = activeId()!;
      if (!membersOf(pair).includes(SAM)) sam.join();
      if (!sam.like(1)) return true;
      const n = shared.find((x) => !swiped(pair, ME, x.id) && fits(x, prefsOf(pair, ME))) ?? shared.find((x) => !t.matches.some((m) => same(m, { pair_id: pair, name_id: x.id })));
      if (n) for (const who of [ME, SAM]) swipe(pair, who, n.id, true);
      changed();
      return false;
    },
    rate: withSam((pair) => {
      const open = t.matches.filter((m) => m.pair_id === pair && !t.ratings.some((r) => same(r, { pair_id: pair, user_id: SAM, name_id: m.name_id })));
      if (!open.length) return "Sam has rated every match so far.";
      open.forEach((m) => put("ratings", { pair_id: pair, user_id: SAM, name_id: m.name_id, stars: 3 + Math.floor(chance(`sam rates ${m.name_id}`) * 3) }));
    }),
    filter: withSam((pair) => {
      const p = prefsOf(pair, SAM);
      const next = p.geos ? { genders: ["f", "u"], geos: null, max_rank: 100, shortens: null } : { genders: ["f", "m", "u"], geos: ["ie", "sc"], max_rank: 500, shortens: true };
      put("member_prefs", { ...p, ...next, pair_id: pair, user_id: SAM });
    }),
    recommend: withSam((pair) => {
      const n = shared.find((x) => !swiped(pair, ME, x.id) && !swiped(pair, SAM, x.id) && !taken(pair, x.name));
      if (!n) return "There are no names left to recommend.";
      recommend(pair, SAM, n.id as string, { gender: n.gender, origin: n.origin, pron: n.pron, meaning: n.meaning, note: "It was my gran’s name" });
    }),
  };

  // ---------------------------------------------------------- starting points
  /** Just signed up, with an invite from Sam waiting. */
  function startNew() {
    t = blank();
    samBrowses("sams-pair");
    changed();
  }
  /** Has been swiping for a while. Three matches came in since the last visit. */
  function startUsed() {
    t = blank();
    const pair = "sams-pair";
    samBrowses(pair);
    t.invites[0].accepted = true;
    join(pair, ME);
    setActive(pair);
    const likes = (yes: boolean, n: number) => shared.filter((x) => !!swiped(pair, SAM, x.id) === yes).filter((_, i) => i % 5 === 0).slice(0, n);
    likes(false, 6).forEach((n) => swipe(pair, ME, n.id, true));
    const matched = likes(true, 8);
    matched.forEach((n) => swipe(pair, ME, n.id, true));
    shared.filter((n) => !swiped(pair, ME, n.id)).slice(0, 12).forEach((n) => swipe(pair, ME, n.id, false));
    matched.slice(0, 5).forEach((n, i) => {
      put("match_views", { pair_id: pair, user_id: ME, name_id: n.id });
      if (i < 4) put("ratings", { pair_id: pair, user_id: SAM, name_id: n.id, stars: 5 - (i % 2) });
      if (i < 3) put("ratings", { pair_id: pair, user_id: ME, name_id: n.id, stars: 5 - i });
    });
    sam.recommend();
    changed();
  }

  let kept: string | null = null;
  try {
    kept = localStorage.getItem(STORE);
    if (kept) t = { ...blank(), ...(JSON.parse(kept) as Tables) };
  } catch {
    kept = null;
  }
  if (!kept) startNew();

  return {
    client, rpc, me, activeId, pairs, pairStats, invites, sam, startNew, startUsed,
    savePrefs: (f: object) => from("member_prefs").upsert({ ...f, pair_id: activeId(), user_id: ME }) as unknown as Promise<Result>,
    prefs: () => prefsOf(activeId() ?? "", ME),
    watch: (w: () => void) => (watchers.add(w), () => void watchers.delete(w)),
    version: () => version,
  };
}
