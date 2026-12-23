"use client";
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { G, firstName, type Geo, type NameCard, type Person, type Popularity } from "@/lib/types";
import { speakName, stopSpeaking } from "@/lib/speech";
import { SpeakerIcon } from "@/components/icons";
import Avatar from "@/components/Avatar";
import { Bone } from "@/components/Skeleton";

// ---------------------------------------------------------------- shared UI context
interface Ctx {
  geos: Record<string, Geo>;
  /** The charts for where the member is. Popularity is about there when we know it. */
  home?: string;
  toast: (msg: string) => void;
  meId?: string;
  people?: Record<string, Person>;
}
export const UICtx = createContext<Ctx>({ geos: {}, toast: () => {} });
export const useUI = () => useContext(UICtx);

// ---------------------------------------------------------------- speaker
let stopActive: (() => void) | null = null;

export function SpeakButton({ n, small }: { n: NameCard; small?: boolean }) {
  const { toast } = useUI();
  const [playing, setPlaying] = useState(false);
  return (
    <button
      className={`speak${small ? " sm" : ""}${playing ? " playing" : ""}`}
      aria-label={`Hear ${n.name}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (playing) {
          stopSpeaking();
          setPlaying(false);
          return;
        }
        stopActive?.();
        stopActive = () => setPlaying(false);
        setPlaying(true);
        speakName(n, () => setPlaying(false), toast);
      }}
    >
      <SpeakerIcon size={small ? 17 : 20} />
    </button>
  );
}

// ---------------------------------------------------------------- popularity
export function Sparkline({ trend, color }: { trend: [number, number][]; color: string }) {
  if (trend.length < 2) return null;
  const w = 64, h = 18;
  const ys = trend.map((t) => t[0]);
  const x0 = Math.min(...ys), x1 = Math.max(...ys);
  // rank 1 at the top; log scale so #1 → #10 reads as clearly as #100 → #1000
  const r = trend.map((t) => Math.log10(Math.max(1, t[1])));
  const r0 = Math.min(...r), r1 = Math.max(...r, r0 + 0.3);
  const pts = trend.map((t, i) => `${(((t[0] - x0) / Math.max(1, x1 - x0)) * w).toFixed(1)},${(2 + ((r[i] - r0) / (r1 - r0)) * (h - 4)).toFixed(1)}`);
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Whether a name is still in a place's charts. Charts end in different years, so this is relative to each one's latest. */
const isCurrent = (p: Popularity, geos: Record<string, Geo>) => p.latest_year >= (geos[p.geo]?.last_year ?? p.latest_year);

/** Places a name charts now, then ones it used to; nearest to home first in each (England & Wales, Ireland, US…). */
export const byRelevance = (pop: Popularity[], geos: Record<string, Geo>) =>
  [...pop].sort((a, b) => Number(isCurrent(b, geos)) - Number(isCurrent(a, geos)) || (geos[a.geo]?.sort ?? 99) - (geos[b.geo]?.sort ?? 99));

/** Today's rank first, with the peak for context. */
function popParts(p: Popularity, geos: Record<string, Geo>) {
  const g = geos[p.geo];
  const place = g?.label ?? p.geo;
  if (!isCurrent(p, geos)) return { flag: g?.flag ?? "", rank: null, place, when: `Peaked at #${p.best} in ${p.best_year}` };
  return { flag: g?.flag ?? "", rank: p.latest, place, when: p.best < p.latest ? `${p.latest_year}, peak #${p.best} in ${p.best_year}` : `${p.latest_year}, its highest yet` };
}

export function popLine(p: Popularity, geos: Record<string, Geo>) {
  const { flag, rank, place, when } = popParts(p, geos);
  return `${flag} ${rank ? `#${rank} in ${place} (${when})` : `Out of the charts in ${place}. ${when}`}`.trim();
}

/** The places to show: just the member's own if we know it, even when the name has never charted there. */
export const localPop = (pop: Popularity[], geos: Record<string, Geo>, home?: string, max = 3) =>
  home ? pop.filter((p) => p.geo === home) : byRelevance(pop, geos).slice(0, max);

export const notCharted = (geos: Record<string, Geo>, home?: string) =>
  home ? `Not in the top charts in ${geos[home]?.label ?? home} since ${geos[home]?.first_year ?? 1995}.` : "Not in the top charts since 1995. A rare find!";

function PopRows({ pop, color }: { pop: Popularity[]; color: string }) {
  const { geos, home } = useUI();
  const shown = localPop(pop, geos, home);
  const more = pop.length - shown.length;
  const rows = shown.map((p) => ({ ...p, ...popParts(p, geos) }));
  return (
    <div className="pop">
      {rows.map((p) => (
        <div className="row" key={p.geo}>
          <span>{p.flag}</span>
          <span>
            {p.rank ? <b>#{p.rank}</b> : "Not charting"} in {p.place}
            <small>{p.when}</small>
          </span>
          {p.trend && <Sparkline trend={p.trend} color={color} />}
        </div>
      ))}
      {!rows.length && <div className="row muted">{notCharted(geos, home)}</div>}
      {more > 0 && <div className="row muted">{rows.length ? "Also charted" : "Charted"} in {more} {home ? (more > 1 ? "other places" : "other place") : "more"}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- recommendations
export function useRecommender(n: NameCard) {
  const { meId, people } = useUI();
  if (!n.rec) return null;
  const person = n.rec.by ? people?.[n.rec.by] : undefined;
  const mine = !!n.rec.by && n.rec.by === meId;
  return { person, mine, text: mine ? "Added by you" : person ? `Added by ${firstName(person.display_name)}` : "Added by your partner" };
}

function RecBanner({ n }: { n: NameCard }) {
  const r = useRecommender(n);
  if (!r) return null;
  return (
    <div className={`rec${r.mine ? " mine" : ""}`}>
      <Avatar name={r.person?.display_name} url={r.person?.avatar_url} />
      <div>
        <b>Personal recommendation</b>
        <span>{r.text}</span>
        {n.rec?.note && <q>{n.rec.note}</q>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- card
export function CardFace({ n, extra }: { n: NameCard; extra?: ReactNode }) {
  const g = G[n.gender];
  const pop = n.popularity ?? [];
  const { geos, home } = useUI();
  // the deck's own popularity follows the filters, so until the full record is here it may just be missing their place
  const known = pop.length > 0 && (!n.popularityIs || !home || pop.some((p) => p.geo === home));
  return (
    <>
      <div className="tint" style={{ background: `linear-gradient(${g.bg},transparent)` }} />
      <div className="initial" style={{ color: g.c }}>
        {n.name[0]}
      </div>
      <i className="hem" style={{ color: g.c }} />
      <div className="stamp yes">Yes!</div>
      <div className="stamp no">Nope</div>
      <RecBanner n={n} />
      <div className="pills">
        <span className="pill" style={{ color: g.c }}>
          {g.label}
        </span>
        {n.origin && <span className="pill">{n.origin}</span>}
        {!n.origin && pop.some((p) => (!home || p.geo === home) && isCurrent(p, geos) && p.latest <= 100) && <span className="pill">Top 100</span>}
      </div>
      <div className="cbody">
        <h1 className="name" style={{ "--len": n.name.length } as CSSProperties}>{n.name}</h1>
        <div className="pron">
          {n.pron && (
            <span className="txt">
              <span className="slash">/</span> {n.pron} <span className="slash">/</span>
            </span>
          )}
          <SpeakButton n={n} />
        </div>
      </div>
      <dl className="meta">
        {n.meaning && (
          <>
            <dt>Meaning</dt>
            <dd>{n.meaning}</dd>
          </>
        )}
        {n.origin && (
          <>
            <dt className="origin">Origin</dt>
            <dd className="origin">{n.origin}</dd>
          </>
        )}
        {!!n.short_forms?.length && (
          <>
            <dt className="short">Shortens to</dt>
            <dd className="short">{n.short_forms.join(", ")}</dd>
          </>
        )}
        <dt>Popular</dt>
        <dd>
          {known ? (
            <PopRows pop={pop} color={g.c} />
          ) : n.popularityIs === "loading" ? (
            <div className="pop" role="status" aria-label="Loading popularity">
              <Bone w="65%" />
              <Bone w="50%" />
            </div>
          ) : (
            <span className="muted">{n.popularityIs === "failed" ? "Couldn\u2019t load this just now." : notCharted(geos)}</span>
          )}
        </dd>
      </dl>
      {extra}
    </>
  );
}
