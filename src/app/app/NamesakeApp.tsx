"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { haptic } from "@/lib/haptics";
import { DeckIcon, GearIcon, MatchesIcon, PlusIcon, RibbonIcon, StarIcon } from "@/components/icons";
import { useRouter } from "next/navigation";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/client";
import { setVoicePref } from "@/lib/speech";
import { filterSummary, sameFilters } from "@/lib/filters";
import { firstName, type Geo, type NameCard, type Gender, type PairView, type Person, type Popularity, type Prefs, type Rec } from "@/lib/types";
import { UICtx, CardFace } from "./Card";
import SwipeView from "./SwipeView";
import { MatchesView, RateView, FinalView, finalNames, type Ratings } from "./ListViews";
import FilterSheet from "./FilterSheet";
import RecommendSheet from "./RecommendSheet";
import PairSwitcher from "./PairSwitcher";

type View = "swipe" | "matches" | "rate" | "final";
type DeckRow = NameCard & { remaining: number };
type Change = RealtimePostgresChangesPayload<Record<string, unknown>>;

const NAME_COLS = "id, name, gender, origin, pron, meaning, say, curated, best_rank, geos, short_forms";
/** A pair's recommendations, by name id. Their details win over the shared entry for the name. */
type Recs = Record<string, Rec & { gender: Gender; origin: string | null; pron: string | null; meaning: string | null }>;
const withRec = (n: NameCard, recs: Recs): NameCard => {
  const r = recs[n.id];
  return r ? { ...n, gender: r.gender, origin: r.origin ?? n.origin, pron: r.pron ?? n.pron, meaning: r.meaning ?? n.meaning, rec: { by: r.by, note: r.note } } : n;
};
/** New names go to the back, except recommendations, which come up right after the card on screen. */
const mergeDeck = (queue: NameCard[], rows: NameCard[]) => {
  const have = new Set(queue.map((n) => n.id));
  const fresh = rows.filter((r) => !have.has(r.id));
  if (!queue.length) return fresh;
  const lead = 1 + queue.slice(1).findIndex((n) => !n.rec);
  const at = lead > 0 ? lead : queue.length;
  return [...queue.slice(0, at), ...fresh.filter((r) => r.rec), ...queue.slice(at), ...fresh.filter((r) => !r.rec)];
};
const DEFAULT_PREFS: Prefs = { genders: ["f", "m", "u"], include_curated: true, origins: null, geos: null, max_rank: 500, year_from: 1995, shortens: null, final_min: 4 };

export default function NamesakeApp({
  me,
  pairs,
  activeId,
  geos,
  origins,
  justPaired,
}: {
  me: { id: string; name: string; avatar: string | null; voice: string };
  pairs: PairView[];
  activeId: string;
  geos: Geo[];
  origins: string[];
  justPaired: boolean;
}) {
  const sb = supabaseBrowser();
  const router = useRouter();
  const pair = pairs.find((p) => p.id === activeId) ?? pairs[0];
  const partnerName = pair.partner ? firstName(pair.partner.display_name) : "your partner";
  const geoMap = useMemo(() => Object.fromEntries(geos.map((g) => [g.code, g])), [geos]);

  const [view, setView] = useState<View>("swipe");
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [partnerPrefs, setPartnerPrefs] = useState<Prefs | null>(null);
  const [queue, setQueue] = useState<NameCard[]>([]);
  const [remaining, setRemaining] = useState(0);
  const [loadingDeck, setLoadingDeck] = useState(true);
  const [history, setHistory] = useState<{ n: NameCard; yes: boolean }[]>([]);
  const [rawLikes, setLikes] = useState<NameCard[]>([]);
  const [rawMatches, setMatches] = useState<NameCard[]>([]);
  const [recs, setRecs] = useState<Recs>({});
  const likes = useMemo(() => rawLikes.map((n) => withRec(n, recs)), [rawLikes, recs]);
  const matches = useMemo(() => rawMatches.map((n) => withRec(n, recs)), [rawMatches, recs]);
  const [adding, setAdding] = useState(false);
  const [ratings, setRatings] = useState<Ratings>({});
  const [sheet, setSheet] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [celebrate, setCelebrate] = useState<NameCard | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fetching = useRef(false);
  // the component is keyed by pair, so this never changes for an instance
  const pairRef = useRef(pair.id);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 1800);
  }, []);

  useEffect(() => setVoicePref(me.voice), [me.voice]);
  useEffect(() => {
    if (!justPaired || !pair.partner) return;
    const t = setTimeout(() => toast(`You're paired with ${partnerName}!`), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------- loading
  const withPopularity = useCallback(
    async (rows: NameCard[]) => {
      if (!rows.length) return rows;
      const { data } = await sb.rpc("name_popularity", { p_ids: rows.map((r) => r.id) });
      const by: Record<string, Popularity[]> = {};
      for (const p of (data ?? []) as (Popularity & { name_id: string })[]) (by[p.name_id] ??= []).push(p);
      return rows.map((r) => ({ ...r, popularity: by[r.id] ?? [] }));
    },
    [sb]
  );

  const loadRecs = useCallback(async () => {
    const pid = pairRef.current;
    const { data } = await sb.from("suggestions").select("name_id, added_by, gender, origin, pron, meaning, note").eq("pair_id", pid);
    if (!data) return;
    setRecs(Object.fromEntries((data as Record<string, string>[]).map((r) => [r.name_id, { by: r.added_by, note: r.note, gender: r.gender as Gender, origin: r.origin, pron: r.pron, meaning: r.meaning }])));
  }, [sb]);

  const topUp = useCallback(
    async (current: NameCard[], reset = false) => {
      if (fetching.current) return;
      fetching.current = true;
      const pid = pairRef.current;
      const { data, error } = await sb.rpc("get_deck", { p_pair: pid, p_limit: 30, p_exclude: reset ? [] : current.map((n) => n.id) });
      const dealt = (data ?? []) as DeckRow[];
      // The deck's own popularity only covers the places and years in the filters. Filters choose which
      // names come up; the facts on a card shouldn't change with them, so use the full record.
      const full = new Map((await withPopularity(dealt)).map((n) => [n.id, n.popularity]));
      fetching.current = false;
      if (pid !== pairRef.current) return;
      setLoadingDeck(false);
      if (error) return toast("Couldn't load names. Check your connection.");
      const rows = dealt.map((n) => ({
        ...n,
        popularity: full.get(n.id)?.length ? full.get(n.id)!.map((p) => ({ ...p, trend: n.popularity.find((x) => x.geo === p.geo)?.trend })) : n.popularity,
      }));
      setRemaining(rows[0]?.remaining != null ? Number(rows[0].remaining) + (reset ? 0 : current.length) : reset ? 0 : current.length);
      setQueue((q) => {
        return mergeDeck(reset ? [] : q, rows);
      });
    },
    [sb, toast, withPopularity]
  );

  const loadPair = useCallback(async () => {
    const pid = pair.id;
    const [pr, lk, mt, rt] = await Promise.all([
      sb.from("member_prefs").select("*").eq("pair_id", pid),
      sb.from("swipes").select(`created_at, names(${NAME_COLS})`).eq("pair_id", pid).eq("user_id", me.id).eq("liked", true).order("created_at", { ascending: false }),
      sb.from("matches").select(`matched_at, names(${NAME_COLS})`).eq("pair_id", pid).order("matched_at", { ascending: false }),
      sb.from("ratings").select("user_id, name_id, stars").eq("pair_id", pid),
      loadRecs(),
    ]);
    if (pid !== pairRef.current) return;
    setHistory([]);
    const prefRows = (pr.data ?? []) as (Prefs & { user_id: string })[];
    const mine = prefRows.find((p) => p.user_id === me.id);
    const theirs = prefRows.find((p) => p.user_id !== me.id);
    if (mine) setPrefs({ ...DEFAULT_PREFS, ...mine });
    setPartnerPrefs(theirs ? { ...DEFAULT_PREFS, ...theirs } : null);
    const likeRows = ((lk.data ?? []) as unknown as { names: NameCard }[]).map((r) => r.names).filter(Boolean);
    const matchRows = ((mt.data ?? []) as unknown as { names: NameCard }[]).map((r) => r.names).filter(Boolean);
    const all = await withPopularity([...new Map([...likeRows, ...matchRows].map((n) => [n.id, n])).values()]);
    const byId = new Map(all.map((n) => [n.id, n]));
    setLikes(likeRows.map((n) => byId.get(n.id)!));
    setMatches(matchRows.map((n) => byId.get(n.id)!));
    const r: Ratings = {};
    for (const x of (rt.data ?? []) as { user_id: string; name_id: string; stars: number }[]) {
      (r[x.name_id] ??= {})[x.user_id === me.id ? "me" : "partner"] = x.stars;
    }
    setRatings(r);
    await topUp([], true);
  }, [pair.id, me.id, sb, topUp, loadRecs, withPopularity]);

  useEffect(() => {
    // async load: state is only set after the awaits resolve
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPair();
  }, [loadPair]);

  // ---------------------------------------------------------- realtime: matches, partner ratings, partner joining
  const queueRef = useRef(queue);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);
  const partnerPrefsRef = useRef(partnerPrefs);
  useEffect(() => {
    partnerPrefsRef.current = partnerPrefs;
  }, [partnerPrefs]);
  useEffect(() => {
    const pid = pair.id;
    const partnerFilters = (raw: unknown) => {
      const row = raw as Prefs & { user_id: string };
      if (row.user_id === me.id) return;
      const next = { ...DEFAULT_PREFS, ...row };
      const before = partnerPrefsRef.current;
      setPartnerPrefs(next);
      // the row also holds their shortlist minimum, which isn't worth a mention
      if (before && !sameFilters(before, next, geos, origins)) toast(`${partnerName} changed their filters`);
    };
    const partnerRating = (raw: unknown, deleted: boolean) => {
      const row = raw as { pair_id?: string; user_id?: string; name_id?: string; stars?: number };
      if (row.pair_id !== pid || !row.name_id || !row.user_id || row.user_id === me.id) return;
      setRatings((r) => ({ ...r, [row.name_id!]: { ...r[row.name_id!], partner: deleted ? undefined : row.stars } }));
    };
    const ch = sb
      .channel(`pair:${pid}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "matches", filter: `pair_id=eq.${pid}` }, async (payload: Change) => {
        const id = (payload.new as { name_id: string }).name_id;
        const { data } = await sb.from("names").select(NAME_COLS).eq("id", id).single();
        if (!data) return;
        const [n] = await withPopularity([data as NameCard]);
        setMatches((m) => (m.some((x) => x.id === n.id) ? m : [n, ...m]));
        haptic([18, 60, 18, 60, 30]);
        setCelebrate(n);
      })
      // Realtime can't filter DELETE events, so those arrive unfiltered: the old row carries
      // its primary key (pair_id, name_id …), which is enough to check the pair.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "matches" }, (payload: Change) => {
        const old = payload.old as { pair_id?: string; name_id?: string };
        if (old.pair_id !== pid || !old.name_id) return;
        setMatches((m) => m.filter((x) => x.id !== old.name_id));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "ratings", filter: `pair_id=eq.${pid}` }, (payload: Change) => partnerRating(payload.new, false))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "ratings", filter: `pair_id=eq.${pid}` }, (payload: Change) => partnerRating(payload.new, false))
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "ratings" }, (payload: Change) => partnerRating(payload.old, true))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "member_prefs", filter: `pair_id=eq.${pid}` }, (payload: Change) => partnerFilters(payload.new))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "member_prefs", filter: `pair_id=eq.${pid}` }, (payload: Change) => partnerFilters(payload.new))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "suggestions", filter: `pair_id=eq.${pid}` }, (payload: Change) => {
        void loadRecs();
        if ((payload.new as { added_by: string }).added_by === me.id) return;
        toast(`${partnerName} recommended a name`);
        void topUp(queueRef.current);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "suggestions" }, (payload: Change) => {
        const old = payload.old as { pair_id?: string; name_id?: string };
        if (old.pair_id !== pid) return;
        void loadRecs();
        setQueue((q) => q.filter((n) => n.id !== old.name_id || !n.rec));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "pair_members", filter: `pair_id=eq.${pid}` }, (payload: Change) => {
        if ((payload.new as { user_id: string }).user_id !== me.id) {
          toast("Your partner just joined!");
          router.refresh();
        }
      })
      .subscribe();
    return () => {
      void sb.removeChannel(ch);
    };
  }, [pair.id, me.id, partnerName, geos, origins, sb, router, toast, topUp, loadRecs, withPopularity]);

  // ---------------------------------------------------------- actions
  const decide = useCallback(
    async (n: NameCard, yes: boolean) => {
      const rest = queue.filter((x) => x.id !== n.id);
      setQueue(rest);
      setRemaining((r) => Math.max(0, r - 1));
      setHistory((h) => [...h.slice(-49), { n, yes }]);
      if (yes) setLikes((l) => [n, ...l.filter((x) => x.id !== n.id)]);
      if (rest.length < 8) void topUp(rest);
      const { error } = await sb.from("swipes").upsert({ pair_id: pair.id, user_id: me.id, name_id: n.id, liked: yes });
      if (error) toast("Couldn't save that swipe. Check your connection.");
    },
    [queue, sb, pair.id, me.id, topUp, toast]
  );

  const undo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setQueue((q) => [last.n, ...q.filter((x) => x.id !== last.n.id)]);
    setRemaining((r) => r + 1);
    if (last.yes) setLikes((l) => l.filter((x) => x.id !== last.n.id));
    await sb.from("swipes").delete().match({ pair_id: pair.id, user_id: me.id, name_id: last.n.id });
  }, [history, sb, pair.id, me.id]);

  const unlike = useCallback(
    async (n: NameCard) => {
      setLikes((l) => l.filter((x) => x.id !== n.id));
      setMatches((m) => m.filter((x) => x.id !== n.id));
      await sb.from("swipes").update({ liked: false }).match({ pair_id: pair.id, user_id: me.id, name_id: n.id });
      toast(`${n.name} removed`);
    },
    [sb, pair.id, me.id, toast]
  );

  const rate = useCallback(
    async (n: NameCard, stars: number | null) => {
      setRatings((r) => ({ ...r, [n.id]: { ...r[n.id], me: stars ?? undefined } }));
      const q = stars
        ? sb.from("ratings").upsert({ pair_id: pair.id, user_id: me.id, name_id: n.id, stars, updated_at: new Date().toISOString() })
        : sb.from("ratings").delete().match({ pair_id: pair.id, user_id: me.id, name_id: n.id });
      const { error } = await q;
      if (error) toast("Couldn't save that rating");
    },
    [sb, pair.id, me.id, toast]
  );

  const savePrefs = useCallback(
    async (p: Prefs) => {
      setPrefs(p);
      setSheet(false);
      setView("swipe");
      setLoadingDeck(true);
      setQueue([]);
      setHistory([]);
      const { error } = await sb.from("member_prefs").upsert({ pair_id: pair.id, user_id: me.id, ...p });
      if (error) toast("Couldn't save filters");
      await topUp([], true);
    },
    [sb, pair.id, me.id, topUp, toast]
  );

  /** After the member adds or takes out recommendations: refresh their likes and matches, leaving the deck where it is. */
  const recsChanged = useCallback(
    async (added: string[], removed?: string) => {
      const out = new Set([...added, ...(removed ? [removed] : [])]);
      setQueue((q) => q.filter((n) => !out.has(n.id)));
      if (removed) {
        setLikes((l) => l.filter((n) => n.id !== removed));
        setMatches((m) => m.filter((n) => n.id !== removed));
      }
      await loadRecs();
      if (!added.length) return;
      const { data } = await sb.from("names").select(NAME_COLS).in("id", added);
      const rows = await withPopularity((data ?? []) as unknown as NameCard[]);
      setLikes((l) => [...rows, ...l.filter((n) => !out.has(n.id))]);
    },
    [sb, loadRecs, withPopularity]
  );

  const people = useMemo(() => {
    const list: Person[] = [{ id: me.id, display_name: me.name, avatar_url: me.avatar }, ...(pair.partner ? [pair.partner] : [])];
    return Object.fromEntries(list.map((p) => [p.id, p]));
  }, [me.id, me.name, me.avatar, pair.partner]);

  const switchPair = useCallback(
    async (id: string) => {
      await sb.from("profiles").update({ active_pair_id: id }).eq("id", me.id);
      router.push(`/app?pair=${id}`);
    },
    [sb, me.id, router]
  );

  // ---------------------------------------------------------- render
  const unrated = matches.filter((n) => !ratings[n.id]?.me).length;
  const finals = finalNames(matches, ratings, prefs.final_min).length;
  const partnerLine = !pair.partner || !partnerPrefs ? null : sameFilters(prefs, partnerPrefs, geos, origins) ? `Same filters as ${partnerName}` : `${partnerName}: ${filterSummary(partnerPrefs, geos)}`;
  const left = loadingDeck ? "" : `${remaining.toLocaleString()} left`;

  const tabs: { id: View; label: string; Icon: typeof DeckIcon; badge?: number; tone?: string }[] = [
    { id: "swipe", label: "Swipe", Icon: DeckIcon },
    { id: "matches", label: "Matches", Icon: MatchesIcon, badge: matches.length },
    { id: "rate", label: "Rate", Icon: StarIcon, badge: unrated, tone: "soft" },
    { id: "final", label: "Shortlist", Icon: RibbonIcon, badge: finals, tone: "gold" },
  ];

  return (
    <UICtx.Provider value={{ geos: geoMap, toast, meId: me.id, people }}>
      <div className="app">
        <header className="topbar">
          <PairSwitcher me={me} pairs={pairs} active={pair} onSwitch={switchPair} />
          <div className="topactions">
            <button className="iconbtn" aria-label="Recommend a name" onClick={() => setAdding(true)}>
              <PlusIcon size={24} />
            </button>
            <Link className="iconbtn" href="/settings" aria-label="Settings">
              <GearIcon size={22} />
            </Link>
          </div>
        </header>

        {view === "swipe" && (
          <SwipeView
            queue={queue}
            loading={loadingDeck}
            filters={filterSummary(prefs, geos)}
            partnerFilters={partnerLine}
            left={left}
            canUndo={history.length > 0}
            onDecide={decide}
            onUndo={undo}
            onFilters={() => setSheet(true)}
            onShowLikes={() => setView("matches")}
            hasLikes={likes.length > 0}
          />
        )}
        {view === "matches" && (
          <MatchesView matches={matches} likes={likes} ratings={ratings} partnerName={partnerName} hasPartner={!!pair.partner} onUnlike={unlike} go={setView} />
        )}
        {view === "rate" && <RateView matches={matches} ratings={ratings} partnerName={partnerName} onRate={rate} go={setView} />}
        {view === "final" && (
          <FinalView
            matches={matches}
            ratings={ratings}
            min={prefs.final_min}
            partnerName={partnerName}
            onMin={(k) => {
              setPrefs((p) => ({ ...p, final_min: k }));
              void sb.from("member_prefs").update({ final_min: k }).match({ pair_id: pair.id, user_id: me.id });
            }}
            go={setView}
          />
        )}

        <nav className="tabbar" aria-label="Sections">
          {tabs.map(({ id, label, Icon, badge, tone }) => (
            <button
              key={id}
              className={view === id ? "on" : ""}
              aria-current={view === id ? "page" : undefined}
              onClick={() => {
                if (view !== id) haptic(4);
                setView(id);
              }}
            >
              <Icon size={26} on={view === id} />
              {label}
              {!!badge && <span className={`badge${tone ? " " + tone : ""}`}>{badge}</span>}
            </button>
          ))}
        </nav>

        <FilterSheet open={sheet} prefs={prefs} partner={pair.partner} partnerPrefs={partnerPrefs} geos={geos} origins={origins} onClose={() => setSheet(false)} onApply={savePrefs} />
        <RecommendSheet
          open={adding}
          pairId={pair.id}
          partnerName={pair.partner ? partnerName : null}
          inDeck={recs}
          onClose={() => setAdding(false)}
          onChanged={recsChanged}
        />
        <div className={`toast${toastMsg ? " show" : ""}`} role="status" aria-live="polite">
          {toastMsg}
        </div>

        {celebrate && (
          <div className="match" role="dialog" aria-modal="true" aria-label={`It's a match: ${celebrate.name}`}>
            <div className="top">
              <div className="kicker">It&apos;s a match</div>
              <div className="big" style={{ "--len": celebrate.name.length } as CSSProperties}>{celebrate.name}</div>
              <p>You and {partnerName} both love this one.</p>
            </div>
            <div className="card">
              <CardFace n={withRec(celebrate, recs)} />
            </div>
            <div className="btnstack">
              <button
                className="btn"
                onClick={() => {
                  setCelebrate(null);
                  setView("rate");
                }}
              >
                Rate it now
              </button>
              <button className="btn ghost" onClick={() => setCelebrate(null)}>
                Keep swiping
              </button>
            </div>
          </div>
        )}
      </div>
    </UICtx.Provider>
  );
}
