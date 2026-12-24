"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { G, firstName, type NameCard } from "@/lib/types";
import { haptic } from "@/lib/haptics";
import { useRoomy } from "@/lib/wide";
import { CrossIcon, ShareIcon, UndoIcon } from "@/components/icons";
import { Bone, CardSkeleton, RowsSkeleton } from "@/components/Skeleton";
import { Dangle, type FeltPiece } from "@/components/Felt";
import BigStars, { StarScale } from "./BigStars";
import { useDeal } from "./useDeal";
import { CardFace, SpeakButton, byRelevance, popLine, useRecommender, useUI } from "./Card";

export type Ratings = Record<string, { me?: number; partner?: number }>;

const stars = (r = 0) => "★".repeat(r);

function sub(n: NameCard, geos: ReturnType<typeof useUI>["geos"]) {
  const top = byRelevance(n.popularity ?? [], geos)[0];
  const facts = [n.origin, n.meaning && `“${n.meaning}”`].filter(Boolean).join(", ");
  return (
    <>
      {n.pron && <b>/{n.pron}/ </b>}
      <span style={{ color: G[n.gender].c }}>{G[n.gender].label}</span>
      {facts && <>, {facts}</>}
      {top && <div>{popLine(top, geos)}</div>}
      <RecLine n={n} />
    </>
  );
}

function RecLine({ n }: { n: NameCard }) {
  const r = useRecommender(n);
  return r && <div className="recline">Personal recommendation. {r.text}.</div>;
}

function Empty({ piece, title, text, action }: { piece: FeltPiece; title: string; text: string; action?: [string, () => void] }) {
  return (
    <div className="empty inline">
      <Dangle piece={piece} />
      <h2>{title}</h2>
      <p>{text}</p>
      {action && (
        <button className="btn" onClick={action[1]}>
          {action[0]}
        </button>
      )}
    </div>
  );
}

type Rate = (n: NameCard, stars: number | null) => void;

/** Your stars for a match, to set or change, and your partner's. */
function RateRow({ n, r, partnerName, onRate }: { n: NameCard; r: Ratings[string]; partnerName: string; onRate: Rate }) {
  return (
    <>
      <div className="stars" role="group" aria-label={`Your rating for ${n.name}`}>
        {[1, 2, 3, 4, 5].map((k) => (
          <button
            key={k}
            className={`star ${k <= (r.me ?? 0) ? "on" : ""}`}
            aria-label={`${k} star${k > 1 ? "s" : ""}`}
            aria-pressed={k <= (r.me ?? 0)}
            onClick={() => {
              haptic(4);
              onRate(n, r.me === k ? null : k);
            }}
          >
            ★
          </button>
        ))}
      </div>
      <div className="whostars">
        {firstName(partnerName)}: {r.partner ? <span className="mini">{stars(r.partner)}</span> : "not rated yet"}
      </div>
    </>
  );
}

/**
 * On roomy screens, a list with the whole card for one of its names alongside: the first, until another is picked.
 * Elsewhere it's just the list. `tile` goes on each name's tile, and `title` wraps its name.
 */
function usePicked(items: NameCard[]) {
  const roomy = useRoomy();
  const [id, setId] = useState<string>();
  const picked = roomy ? (items.find((n) => n.id === id) ?? items[0]) : undefined;
  return {
    picked,
    tile: (n: NameCard) => (roomy ? { className: `pickable${n === picked ? " picked" : ""}`, onClick: () => setId(n.id) } : {}),
    title: (n: NameCard): ReactNode =>
      roomy ? (
        <button className="pick" aria-pressed={n === picked} onClick={() => setId(n.id)}>
          {n.name}
        </button>
      ) : (
        n.name
      ),
  };
}

function Detail({ n, children }: { n: NameCard; children?: ReactNode }) {
  return (
    <aside className="detail" aria-label={`About ${n.name}`}>
      <div className="deck">
        <div className="card" key={n.id}>
          <CardFace n={n} />
        </div>
      </div>
      {children && <div className="rating">{children}</div>}
    </aside>
  );
}

/** Share sheet where there is one, otherwise copy to the clipboard. */
async function shareList(title: string, text: string, toast: (m: string) => void) {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(`${title} copied`);
  } catch {
    toast("Couldn't copy here");
  }
}

function ShareButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="iconbtn" aria-label="Share list" onClick={onClick}>
      <ShareIcon size={22} />
    </button>
  );
}

/**
 * A list row you can drag left to reveal Remove. The ✕ does the same job for mouse, keyboard
 * and screen reader users; on touch screens it stays hidden until focused.
 */
function SwipeRow({ children, label, onRemove, tile }: { children: ReactNode; label: string; onRemove: () => void; tile?: { className?: string; onClick?: () => void } }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let x0 = 0, y0 = 0, dx = 0, mode: "" | "x" | "y" = "", base = 0, active = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || (e.target as HTMLElement).closest("button")) return;
      x0 = e.clientX; y0 = e.clientY; dx = 0; mode = ""; active = true;
      base = open ? -96 : 0;
    };
    const move = (e: PointerEvent) => {
      if (!active) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (!mode && Math.hypot(mx, my) > 8) {
        mode = Math.abs(mx) > Math.abs(my) ? "x" : "y";
        if (mode === "x") {
          try {
            el.setPointerCapture(e.pointerId);
          } catch {}
          el.style.transition = "none";
        }
      }
      if (mode !== "x") return;
      dx = Math.min(0, Math.max(-140, base + mx));
      el.style.transform = `translateX(${dx}px)`;
    };
    const up = () => {
      if (mode === "x") {
        el.style.transition = "";
        const next = dx < -48;
        el.style.transform = next ? "translateX(-96px)" : "";
        if (next && !open) haptic(6);
        setOpen(next);
      }
      active = false;
      mode = "";
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [open]);
  return (
    <div className={`swiperow ${tile?.className ?? ""}`} onClick={tile?.onClick}>
      <button className="reveal" aria-hidden tabIndex={-1} onClick={onRemove}>
        Remove
      </button>
      <div
        ref={ref}
        className="item"
        onClick={() => {
          if (!open) return;
          setOpen(false);
          if (ref.current) ref.current.style.transform = "";
        }}
      >
        {children}
        <button className="rm" aria-label={label} title={label} onClick={onRemove}>
          <CrossIcon size={18} />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- matches + my likes
export function MatchesView({
  loading,
  matches,
  fresh,
  likes,
  ratings,
  partnerName,
  hasPartner,
  start,
  onUnlike,
  onRate,
  go,
}: {
  loading: boolean;
  matches: NameCard[];
  /** Matches they've only just been shown. */
  fresh: string[];
  likes: NameCard[];
  ratings: Ratings;
  partnerName: string;
  hasPartner: boolean;
  /** The list to open on, when they came for a particular one. */
  start?: "matches" | "likes";
  onUnlike: (n: NameCard) => void;
  onRate: Rate;
  go: (v: "swipe" | "rate") => void;
}) {
  const { geos, toast } = useUI();
  const [mode, setMode] = useState<"matches" | "likes">(start ?? (hasPartner ? "matches" : "likes"));
  const [g, setG] = useState<"all" | "f" | "m" | "u">("all");
  const base = mode === "matches" ? matches : likes;
  const items = base.filter((n) => g === "all" || n.gender === g);
  const matchIds = new Set(matches.map((m) => m.id));
  const { picked, tile, title } = usePicked(items);

  const listText = () => base.map((n) => `${n.name}${n.pron ? ` (/${n.pron}/)` : ""}, ${G[n.gender].label.toLowerCase()}${n.origin ? `, ${n.origin}` : ""}${n.meaning ? `: ${n.meaning}` : ""}`).join("\n");
  const row = (n: NameCard) => (
    <>
      <span className="dot" style={{ background: G[n.gender].c }} />
      <div className="info">
        <div className="nm">
          {title(n)}
          {mode === "likes" && matchIds.has(n.id) && <span className="tag">Match</span>}
          {mode === "matches" && !ratings[n.id]?.me && fresh.includes(n.id) && <span className="tag">New</span>}
          {mode === "matches" && ratings[n.id]?.me && <span className="mini">{stars(ratings[n.id].me)}</span>}
        </div>
        <div className="sub">{sub(n, geos)}</div>
      </div>
      <SpeakButton n={n} small />
    </>
  );

  return (
    <main className="view scroller">
      <header className="largetitle">
        <h1>{mode === "matches" ? "Matches" : "My likes"}</h1>
        {!!base.length && <ShareButton onClick={() => shareList(mode === "matches" ? "Our matches" : "My likes", listText(), toast)} />}
      </header>
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={mode === "matches"} className={mode === "matches" ? "on" : ""} onClick={() => setMode("matches")}>
          Matches {!loading && <span className="n">{matches.length}</span>}
        </button>
        <button role="tab" aria-selected={mode === "likes"} className={mode === "likes" ? "on" : ""} onClick={() => setMode("likes")}>
          My likes {!loading && <span className="n">{likes.length}</span>}
        </button>
      </div>
      {!loading && base.length > 4 && (
        <div className="chiprow">
          {(["all", "f", "m", "u"] as const)
            .filter((k) => k === "all" || base.some((n) => n.gender === k))
            .map((k) => (
              <button key={k} className={`chip ${g === k ? "on" : ""}`} onClick={() => setG(k)}>
                {k === "all" ? "All" : G[k].plural}
              </button>
            ))}
        </div>
      )}
      {loading ? (
        <RowsSkeleton />
      ) : !items.length ? (
        mode === "matches" ? (
          hasPartner ? (
            <Empty piece="heart" title="No matches yet" text={`When you and ${partnerName} both swipe right on a name, it lands here.`} action={["Keep swiping", () => go("swipe")]} />
          ) : (
            <Empty
              piece="moon"
              title="Waiting for your partner"
              text="Matches appear once your partner accepts the invite and likes the same names. Your likes are saved in the meantime, and you can resend the invite from Settings."
              action={["Keep swiping", () => go("swipe")]}
            />
          )
        ) : (
          <Empty piece="heart" title="No likes yet" text="Swipe right on names you love and they'll land here." action={["Start swiping", () => go("swipe")]} />
        )
      ) : (
        <div className="split">
          <div>
            <div className="rows">
              {items.map((n) =>
                mode === "likes" ? (
                  <SwipeRow key={n.id} tile={tile(n)} label={`Remove ${n.name}`} onRemove={() => onUnlike(n)}>
                    {row(n)}
                  </SwipeRow>
                ) : (
                  <div key={n.id} {...tile(n)} className={`item ${tile(n).className ?? ""}`}>
                    {row(n)}
                  </div>
                )
              )}
            </div>
            {mode === "likes" && <p className="listfoot swipehint">Swipe a name left to remove it.</p>}
          </div>
          {picked && (
            <Detail n={picked}>{matchIds.has(picked.id) && <RateRow n={picked} r={ratings[picked.id] ?? {}} partnerName={partnerName} onRate={onRate} />}</Detail>
          )}
        </div>
      )}
      {mode === "matches" && matches.some((m) => !ratings[m.id]?.me) && (
        <button className="btn block listcta" onClick={() => go("rate")}>
          Rate your matches
        </button>
      )}
    </main>
  );
}

// ---------------------------------------------------------------- rate (showdown)
export function RateView({
  loading,
  matches,
  ratings,
  partnerName,
  onRate,
  go,
}: {
  loading: boolean;
  matches: NameCard[];
  ratings: Ratings;
  partnerName: string;
  onRate: (n: NameCard, stars: number | null) => void;
  go: (v: "swipe" | "matches" | "final") => void;
}) {
  const [mode, setMode] = useState<"deck" | "all">("deck");
  const [skipped, setSkipped] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [front, setFront] = useState<string | null>(null);
  const [picked, setPicked] = useState(0);
  const busy = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const stampRef = useRef<HTMLDivElement>(null);

  const unrated = matches.filter((n) => !ratings[n.id]?.me);
  let q = unrated.filter((n) => !skipped.includes(n.id)).concat(unrated.filter((n) => skipped.includes(n.id)));
  if (front && q.some((n) => n.id === front)) q = [q.find((n) => n.id === front)!, ...q.filter((n) => n.id !== front)];
  const rated = matches.length - unrated.length;

  function rate(k: number) {
    const n = q[0];
    if (!n || busy.current) return;
    busy.current = true;
    haptic(k >= 4 ? 12 : 6);
    setPicked(k);
    if (stampRef.current) {
      stampRef.current.textContent = stars(k);
      stampRef.current.classList.add("show");
    }
    const dir = k >= 4 ? 1 : k <= 2 ? -1 : 0;
    setTimeout(() => {
      const c = cardRef.current;
      if (c) {
        c.style.transition = "transform .38s ease-in, opacity .38s ease-in";
        c.style.transform = dir ? `translate(${dir * (innerWidth + 200)}px,-30px) rotate(${dir * 24}deg)` : "translateY(-120%) rotate(-4deg)";
        c.style.opacity = "0";
      }
    }, 260);
    setTimeout(() => {
      busy.current = false;
      setPicked(0);
      setHistory((h) => [...h, n.id]);
      setSkipped((s) => s.filter((x) => x !== n.id));
      onRate(n, k);
    }, 660);
  }
  function skip() {
    if (busy.current || q.length < 2) return;
    const id = q[0].id;
    setSkipped((s) => s.filter((x) => x !== id).concat(id));
    if (front === id) setFront(null);
  }
  function undo() {
    const id = history[history.length - 1];
    if (!id || busy.current) return;
    setHistory((h) => h.slice(0, -1));
    setFront(id);
    const n = matches.find((m) => m.id === id);
    if (n) onRate(n, null);
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (mode !== "deck" || (e.target as HTMLElement)?.closest?.("input,select,textarea") || document.querySelector(".match:not(.leaving)")) return;
      if (/^[1-5]$/.test(e.key)) rate(+e.key);
      if (e.key === "ArrowRight") skip();
      if (e.key === "Backspace") undo();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });

  const deal = useDeal(loading, q[0]?.id);
  const deckMode = mode === "deck" || !matches.length;
  return (
    <main className={`view${deckMode ? "" : " scroller"}`}>
      <header className="largetitle">
        <h1>Rate</h1>
        <span className="side">{matches.length ? `${rated} of ${matches.length} rated` : ""}</span>
      </header>
      {!!matches.length && (
        <div className="seg" role="tablist" style={{ marginBottom: 12 }}>
          <button role="tab" aria-selected={mode === "deck"} className={mode === "deck" ? "on" : ""} onClick={() => setMode("deck")}>
            Showdown {!!unrated.length && <span className="n">{unrated.length}</span>}
          </button>
          <button role="tab" aria-selected={mode === "all"} className={mode === "all" ? "on" : ""} onClick={() => setMode("all")}>
            All ratings <span className="n">{rated}</span>
          </button>
        </div>
      )}
      {deckMode ? (
        <>
          <div className="deck">
            {loading ? null : !matches.length ? (
              <Empty piece="star" title="Nothing to rate yet" text="Names you both swipe right on show up here for the showdown." action={["Start swiping", () => go("swipe")]} />
            ) : !q.length ? (
              <Empty
                piece="bunny"
                title="Showdown done"
                text={`You've rated every match. Names you and ${partnerName} both rate highly make the shortlist.`}
                action={["See the shortlist", () => go("final")]}
              />
            ) : (
              q
                .slice(0, 2)
                .map((n, i) => (
                  <div
                    key={n.id}
                    ref={i === 0 ? cardRef : undefined}
                    className={`card${i === 0 ? " top" : ""}${n.id === deal.dealt ? " dealt" : ""}`}
                    style={{ cursor: "default", transform: i ? "translateY(10px) scale(.96)" : undefined, zIndex: 10 - i }}
                    aria-hidden={i > 0}
                  >
                    <CardFace n={n} extra={i === 0 ? <div className="rstamp" ref={stampRef} /> : undefined} />
                  </div>
                ))
                .reverse()
            )}
            {deal.blank && <CardSkeleton drop={deal.drop} leaving={deal.leaving} />}
          </div>
          {loading && (
            <div className="bigstars" style={{ flex: "none", paddingBottom: 54 }} aria-hidden>
              {[1, 2, 3, 4, 5].map((k) => (
                <Bone key={k} h="auto" r="50%" style={{ flex: 1, aspectRatio: 1, maxWidth: 58 }} />
              ))}
            </div>
          )}
          {!loading && !!q.length && (
            <div style={{ flex: "none" }}>
              <BigStars value={picked} onPick={rate} />
              <div className="ratectl">
                <button className="ctlbtn" disabled={!history.length} onClick={undo}>
                  <UndoIcon size={17} /> Undo
                </button>
                <StarScale />
                <button className="ctlbtn" disabled={q.length < 2} onClick={skip}>
                  Skip
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="rows" style={{ marginTop: 0 }}>
          {[...matches]
            .sort((a, b) => (ratings[b.id]?.me ?? 0) - (ratings[a.id]?.me ?? 0))
            .map((n) => {
              const r = ratings[n.id] ?? {};
              return (
                <div className="item rate" key={n.id}>
                  <div className="info">
                    <div className="nm">{n.name}</div>
                    <RateRow n={n} r={r} partnerName={partnerName} onRate={onRate} />
                  </div>
                  <SpeakButton n={n} small />
                </div>
              );
            })}
        </div>
      )}
    </main>
  );
}

// ---------------------------------------------------------------- final
export function finalNames(matches: NameCard[], ratings: Ratings, min: number) {
  return matches
    .map((n) => ({ n, r: ratings[n.id] ?? {} }))
    .filter(({ r }) => r.me && r.partner && (r.me + r.partner) / 2 >= min)
    .sort((a, b) => b.r.me! + b.r.partner! - (a.r.me! + a.r.partner!) || Math.min(b.r.me!, b.r.partner!) - Math.min(a.r.me!, a.r.partner!));
}

export function FinalView({
  loading,
  matches,
  ratings,
  min,
  partnerName,
  onRate,
  onMin,
  go,
}: {
  loading: boolean;
  matches: NameCard[];
  ratings: Ratings;
  min: number;
  partnerName: string;
  onRate: Rate;
  onMin: (k: number) => void;
  go: (v: "swipe" | "rate") => void;
}) {
  const { geos, toast } = useUI();
  const items = finalNames(matches, ratings, min);
  const { picked, tile, title } = usePicked(items.map(({ n }) => n));
  const waiting = matches.filter((n) => ratings[n.id]?.me && !ratings[n.id]?.partner).length;
  const mine = matches.filter((n) => !ratings[n.id]?.me).length;
  const listText = () =>
    items.map(({ n, r }, i) => `${i + 1}. ${n.name}: you ${stars(r.me)}, ${firstName(partnerName)} ${stars(r.partner)}${n.pron ? ` (/${n.pron}/)` : ""}${n.meaning ? `. ${n.meaning}` : ""}`).join("\n");
  return (
    <main className="view scroller ranked">
      <header className="largetitle">
        <h1>Shortlist</h1>
        {!!items.length && <ShareButton onClick={() => shareList("Our shortlist", listText(), toast)} />}
      </header>
      <div className="seg" role="radiogroup" aria-label="Which names make the shortlist">
        {[
          [5, "Both 5★"],
          [4, "Avg 4★+"],
          [3, "Avg 3★+"],
        ].map(([k, l]) => (
          <button key={k} role="radio" aria-checked={k === min} className={k === min ? "on" : ""} onClick={() => onMin(k as number)}>
            {l}
          </button>
        ))}
      </div>
      {loading ? (
        <RowsSkeleton />
      ) : !items.length ? (
        <Empty
          piece="duck"
          title="Nothing here yet"
          text={
            matches.length
              ? `Matches you both rate ${min === 5 ? "5★" : `${min}★ or higher on average`} appear here.${mine ? ` You have ${mine} still to rate.` : ""}${waiting ? ` ${firstName(partnerName)} hasn't rated ${waiting} yet.` : ""}`
              : "Match some names first, then rate them."
          }
          action={mine ? ["Rate names", () => go("rate")] : matches.length ? undefined : ["Start swiping", () => go("swipe")]}
        />
      ) : (
        <div className="split">
          <div className="rows">
            {items.map(({ n, r }, i) => (
              <div key={n.id} {...tile(n)} className={`item ${tile(n).className ?? ""}`}>
                <span className="rank">{i + 1}</span>
                <div className="info">
                  <div className="nm">{title(n)}</div>
                  <div className="sub">{sub(n, geos)}</div>
                  <div className="whostars">
                    <span>
                      You <span className="mini">{stars(r.me)}</span>
                    </span>
                    <span>
                      {firstName(partnerName)} <span className="mini">{stars(r.partner)}</span>
                    </span>
                  </div>
                </div>
                <SpeakButton n={n} small />
              </div>
            ))}
          </div>
          {picked && (
            <Detail n={picked}>
              <RateRow n={picked} r={ratings[picked.id] ?? {}} partnerName={partnerName} onRate={onRate} />
            </Detail>
          )}
        </div>
      )}
    </main>
  );
}
