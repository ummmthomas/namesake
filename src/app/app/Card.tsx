"use client";
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { G, firstName, type Geo, type NameCard, type Person, type Popularity } from "@/lib/types";
import { speakName, stopSpeaking } from "@/lib/speech";
import { SpeakerIcon } from "@/components/icons";
import Avatar from "@/components/Avatar";

// ---------------------------------------------------------------- shared UI context
interface Ctx {
  geos: Record<string, Geo>;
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

export function popLine(p: Popularity, geos: Record<string, Geo>) {
  const g = geos[p.geo];
  return `${g?.flag ?? ""} #${p.best} in ${g?.label ?? p.geo} (${p.best_year})`.trim();
}

function PopRows({ pop, color, max = 3 }: { pop: Popularity[]; color: string; max?: number }) {
  const { geos } = useUI();
  const rows = [...pop].sort((a, b) => a.best - b.best).slice(0, max);
  return (
    <div className="pop">
      {rows.map((p) => (
        <div className="row" key={p.geo}>
          <span>{geos[p.geo]?.flag}</span>
          <span>
            <b>#{p.best}</b> <span className="muted">in {geos[p.geo]?.label ?? p.geo}, {p.best_year}</span>
          </span>
          {p.trend && <Sparkline trend={p.trend} color={color} />}
        </div>
      ))}
      {pop.length > max && <div className="row muted">Also charted in {pop.length - max} more</div>}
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
    <div className="rec">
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
  return (
    <>
      <div className="tint" style={{ background: `linear-gradient(${g.bg},transparent)` }} />
      <div className="initial" style={{ color: g.c }}>
        {n.name[0]}
      </div>
      <div className="stamp yes">Yes!</div>
      <div className="stamp no">Nope</div>
      <RecBanner n={n} />
      <div className="pills">
        <span className="pill" style={{ color: g.c }}>
          {g.label}
        </span>
        {n.origin && <span className="pill">{n.origin}</span>}
        {!n.origin && n.best_rank && n.best_rank <= 100 && <span className="pill">Top 100</span>}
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
        <dd>{pop.length ? <PopRows pop={pop} color={g.c} /> : <span className="muted">Not in the top charts since 1995. A rare find!</span>}</dd>
      </dl>
      {extra}
    </>
  );
}
