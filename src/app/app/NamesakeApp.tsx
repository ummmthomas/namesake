"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { haptic } from "@/lib/haptics";
import { DeckIcon, GearIcon, MatchesIcon, RibbonIcon, StarIcon } from "@/components/icons";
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

const NAME_COLS = "id, name, gender, origin, pron, meaning, say, curated, best_rank, geos, short_forms";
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
  const gs = prefs.genders.length === 3 ? "All names" : prefs.genders.map((g) => ({ f: "Girls", m: "Boys", u: "Unisex" })[g]).join(" & ");
  const places = prefs.geos === null ? (geos.length ? "everywhere" : "") : prefs.geos.length ? "in " + prefs.geos.map((g) => geoMap[g]?.label ?? g).slice(0, 2).join(", ") + (prefs.geos.length > 2 ? ` +${prefs.geos.length - 2}` : "") : "";
  const short = prefs.shortens === null ? "" : prefs.shortens ? ", can be shortened" : ", can't be shortened";
  const filters = (places ? `${gs}, top ${prefs.max_rank} ${places}` : gs) + short;
  const left = loadingDeck ? "" : `${remaining.toLocaleString()} left`;

  const tabs: { id: View; label: string; Icon: typeof DeckIcon; badge?: number; tone?: string }[] = [
    { id: "swipe", label: "Swipe", Icon: DeckIcon },
    { id: "matches", label: "Matches", Icon: MatchesIcon, badge: matches.length },
    { id: "rate", label: "Rate", Icon: StarIcon, badge: unrated, tone: "soft" },
    { id: "final", label: "Shortlist", Icon: RibbonIcon, badge: finals, tone: "gold" },
  ];

  return (
    <UICtx.Provider value={{ geos: geoMap, toast }}>
      <div className="app">
        <header className="topbar">
          <PairSwitcher me={me} pairs={pairs} active={pair} onSwitch={switchPair} />
          <Link className="iconbtn" href="/settings" aria-label="Settings">
            <GearIcon size={22} />
          </Link>
        </header>

        {view === "swipe" && (
          <SwipeView
            queue={queue}
            loading={loadingDeck}
            filters={filters}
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

        <FilterSheet open={sheet} prefs={prefs} geos={geos} origins={origins} onClose={() => setSheet(false)} onApply={savePrefs} />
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
              <CardFace n={celebrate} />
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
