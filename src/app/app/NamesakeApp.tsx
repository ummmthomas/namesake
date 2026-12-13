"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/client";
import { setVoicePref } from "@/lib/speech";
import { firstName, type Geo, type NameCard, type PairView, type Popularity, type Prefs } from "@/lib/types";
import { UICtx, CardFace } from "./Card";
import SwipeView from "./SwipeView";
import { MatchesView, RateView, FinalView, finalNames, type Ratings } from "./ListViews";
import FilterSheet from "./FilterSheet";
import PairSwitcher from "./PairSwitcher";

type View = "swipe" | "matches" | "rate" | "final";
type DeckRow = NameCard & { remaining: number };
type Change = RealtimePostgresChangesPayload<Record<string, unknown>>;

const NAME_COLS = "id, name, gender, origin, pron, meaning, say, curated, best_rank";
const DEFAULT_PREFS: Prefs = { genders: ["f", "m", "u"], include_curated: true, origins: null, geos: null, max_rank: 500, year_from: 1995, final_min: 4 };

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
  const [queue, setQueue] = useState<NameCard[]>([]);
  const [remaining, setRemaining] = useState(0);
  const [loadingDeck, setLoadingDeck] = useState(true);
  const [history, setHistory] = useState<{ n: NameCard; yes: boolean }[]>([]);
  const [likes, setLikes] = useState<NameCard[]>([]);
  const [matches, setMatches] = useState<NameCard[]>([]);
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

  const topUp = useCallback(
    async (current: NameCard[], reset = false) => {
      if (fetching.current) return;
      fetching.current = true;
      const pid = pairRef.current;
      const { data, error } = await sb.rpc("get_deck", { p_pair: pid, p_limit: 30, p_exclude: reset ? [] : current.map((n) => n.id) });
      fetching.current = false;
      if (pid !== pairRef.current) return;
      setLoadingDeck(false);
      if (error) return toast("Couldn't load names. Check your connection.");
      const rows = (data ?? []) as DeckRow[];
      setRemaining(rows[0]?.remaining != null ? Number(rows[0].remaining) + (reset ? 0 : current.length) : reset ? 0 : current.length);
      setQueue((q) => {
        const base = reset ? [] : q;
        const have = new Set(base.map((n) => n.id));
        return [...base, ...rows.filter((r) => !have.has(r.id))];
      });
    },
    [sb, toast]
  );

  const loadPair = useCallback(async () => {
    const pid = pair.id;
    const [pr, lk, mt, rt] = await Promise.all([
      sb.from("member_prefs").select("*").eq("pair_id", pid).eq("user_id", me.id).maybeSingle(),
      sb.from("swipes").select(`created_at, names(${NAME_COLS})`).eq("pair_id", pid).eq("user_id", me.id).eq("liked", true).order("created_at", { ascending: false }),
      sb.from("matches").select(`matched_at, names(${NAME_COLS})`).eq("pair_id", pid).order("matched_at", { ascending: false }),
      sb.from("ratings").select("user_id, name_id, stars").eq("pair_id", pid),
    ]);
    if (pid !== pairRef.current) return;
    setHistory([]);
    if (pr.data) setPrefs({ ...DEFAULT_PREFS, ...(pr.data as Prefs) });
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
  }, [pair.id, me.id, sb, topUp, withPopularity]);

  useEffect(() => {
    // async load: state is only set after the awaits resolve
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPair();
  }, [loadPair]);

  // ---------------------------------------------------------- realtime: matches, partner ratings, partner joining
  useEffect(() => {
    const pid = pair.id;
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
  }, [pair.id, me.id, sb, router, toast, withPopularity]);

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
  const gs = prefs.genders.length === 3 ? "All genders" : prefs.genders.map((g) => ({ f: "Girls", m: "Boys", u: "Unisex" })[g]).join(" + ");
  const places = prefs.geos === null ? (geos.length ? "everywhere" : "") : prefs.geos.length ? prefs.geos.map((g) => geoMap[g]?.label ?? g).slice(0, 2).join(", ") + (prefs.geos.length > 2 ? ` +${prefs.geos.length - 2}` : "") : "";
  const summary = [gs, places && `top ${prefs.max_rank} ${places}`, `${remaining.toLocaleString()} left`].filter(Boolean).join(" · ");

  return (
    <UICtx.Provider value={{ geos: geoMap, toast }}>
      <div className="shell app">
        <header className="top">
          <PairSwitcher me={me} pairs={pairs} active={pair} onSwitch={switchPair} />
          <div className="toprow">
            <button className="iconbtn" onClick={() => setSheet(true)} aria-label="Filters">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              Filters
            </button>
            <Link className="iconbtn round" href="/settings" aria-label="Settings">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
              </svg>
            </Link>
          </div>
        </header>

        <nav className="tabs">
          <button className={view === "swipe" ? "on" : ""} onClick={() => setView("swipe")}>
            Swipe
          </button>
          <button className={view === "matches" ? "on" : ""} onClick={() => setView("matches")}>
            Matches<span className="badge">{matches.length}</span>
          </button>
          <button className={view === "rate" ? "on" : ""} onClick={() => setView("rate")}>
            Rate{!!unrated && <span className="badge soft">{unrated}</span>}
          </button>
          <button className={view === "final" ? "on" : ""} onClick={() => setView("final")}>
            Final<span className="badge gold">{finals}</span>
          </button>
        </nav>

        {view === "swipe" && (
          <SwipeView
            queue={queue}
            loading={loadingDeck}
            summary={summary}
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

        <FilterSheet open={sheet} prefs={prefs} geos={geos} origins={origins} onClose={() => setSheet(false)} onApply={savePrefs} />
        <div className={`toast${toastMsg ? " show" : ""}`}>{toastMsg}</div>

        {celebrate && (
          <div className="match" onClick={() => setCelebrate(null)}>
            <div className="box" onClick={(e) => e.stopPropagation()}>
              <div className="kicker">It&apos;s a match</div>
              <div className="big">{celebrate.name}</div>
              <p className="muted">You and {partnerName} both love this one.</p>
              <div className="card" style={{ position: "relative", height: 320, margin: "14px 0", textAlign: "left", cursor: "default" }}>
                <CardFace n={celebrate} />
              </div>
              <div className="rowc">
                <button className="btn" onClick={() => setCelebrate(null)}>
                  Keep swiping
                </button>
                <button
                  className="btn ghost"
                  onClick={() => {
                    setCelebrate(null);
                    setView("rate");
                  }}
                >
                  Rate it
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </UICtx.Provider>
  );
}
