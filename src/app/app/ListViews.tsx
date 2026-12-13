"use client";
import { useEffect, useRef, useState } from "react";
import { G, firstName, type NameCard } from "@/lib/types";
import { CardFace, SpeakButton, popLine, useUI } from "./Card";

export type Ratings = Record<string, { me?: number; partner?: number }>;

const stars = (r = 0) => "★".repeat(r);

function sub(n: NameCard, geos: ReturnType<typeof useUI>["geos"]) {
  const best = [...(n.popularity ?? [])].sort((a, b) => a.best - b.best)[0];
  return (
    <>
      {n.pron && <b>/{n.pron}/ · </b>}
      <span style={{ color: G[n.gender].c }}>{G[n.gender].label}</span>
      {n.origin && ` · ${n.origin}`}
      {n.meaning && ` · ${n.meaning}`}
      {best && ` · ${popLine(best, geos)}`}
    </>
  );
}

function Empty({ title, text, action }: { title: string; text: string; action?: [string, () => void] }) {
  return (
    <div className="empty inline">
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

async function copy(text: string, toast: (m: string) => void, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied`);
  } catch {
    toast("Couldn't copy here");
  }
}

// ---------------------------------------------------------------- matches + my likes
export function MatchesView({
  matches,
  likes,
  ratings,
  partnerName,
  hasPartner,
  onUnlike,
  go,
}: {
  matches: NameCard[];
  likes: NameCard[];
  ratings: Ratings;
  partnerName: string;
  hasPartner: boolean;
  onUnlike: (n: NameCard) => void;
  go: (v: "swipe" | "rate") => void;
}) {
  const { geos, toast } = useUI();
  const [mode, setMode] = useState<"matches" | "likes">(hasPartner ? "matches" : "likes");
  const [g, setG] = useState<"all" | "f" | "m" | "u">("all");
  const base = mode === "matches" ? matches : likes;
  const items = base.filter((n) => g === "all" || n.gender === g);
  const matchIds = new Set(matches.map((m) => m.id));

  return (
    <main className="view">
      <div className="listhead">
        <h2>{mode === "matches" ? "Your matches" : "My likes"}</h2>
        {!!base.length && (
          <button
            className="iconbtn"
            onClick={() => copy(base.map((n) => `${n.name}${n.pron ? ` (/${n.pron}/)` : ""} – ${G[n.gender].label}${n.origin ? `, ${n.origin}` : ""}${n.meaning ? `: ${n.meaning}` : ""}`).join("\n"), toast, "List")}
          >
            Copy list
          </button>
        )}
      </div>
      <div className="chiprow">
        <button className={`chip ${mode === "matches" ? "on" : ""}`} onClick={() => setMode("matches")}>
          Matches · {matches.length}
        </button>
        <button className={`chip ${mode === "likes" ? "on" : ""}`} onClick={() => setMode("likes")}>
          My likes · {likes.length}
        </button>
        {(["f", "m", "u"] as const)
          .filter((k) => base.some((n) => n.gender === k))
          .map((k) => (
            <button key={k} className={`chip ${g === k ? "on" : ""}`} onClick={() => setG(g === k ? "all" : k)}>
              {G[k].plural}
            </button>
          ))}
      </div>
      <div className="list">
        {!items.length ? (
          mode === "matches" ? (
            hasPartner ? (
              <Empty
                title="No matches yet"
                text={`When you and ${partnerName} both swipe right on a name, it lands here. Keep swiping!`}
                action={["Keep swiping", () => go("swipe")]}
              />
            ) : (
              <Empty
                title="Waiting for your partner"
                text="Matches appear once your partner accepts the invite and likes the same names. Your likes are saved in the meantime. You can resend the invite from Settings."
                action={["Keep swiping", () => go("swipe")]}
              />
            )
          ) : (
            <Empty title="Nothing here yet" text="Swipe right on names you love and they'll land here." action={["Start swiping", () => go("swipe")]} />
          )
        ) : (
          items.map((n) => (
            <div className="item" key={n.id}>
              <span className="dot" style={{ background: G[n.gender].c }} />
              <div className="info">
                <div className="nm">
                  {n.name}
                  {mode === "likes" && matchIds.has(n.id) && <span className="mini" style={{ color: "var(--yes)" }}> ♥ match</span>}
                  {mode === "matches" && ratings[n.id]?.me && <span className="mini"> {stars(ratings[n.id].me)}</span>}
                </div>
                <div className="sub">{sub(n, geos)}</div>
              </div>
              <SpeakButton n={n} small />
              {mode === "likes" && (
                <button className="rm" aria-label={`Remove ${n.name}`} onClick={() => onUnlike(n)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              )}
            </div>
          ))
        )}
        {mode === "matches" && matches.some((m) => !ratings[m.id]?.me) && (
          <button className="btn ghost block" onClick={() => go("rate")}>
            Rate your matches
          </button>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------- rate (showdown)
export function RateView({
  matches,
  ratings,
  partnerName,
  onRate,
  go,
}: {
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
  const [hover, setHover] = useState(0);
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
    setHover(k);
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
      setHover(0);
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
      if (mode !== "deck" || (e.target as HTMLElement)?.closest?.("input,select,textarea")) return;
      if (/^[1-5]$/.test(e.key)) rate(+e.key);
      if (e.key === "ArrowRight") skip();
      if (e.key === "Backspace") undo();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });

  const deckMode = mode === "deck" || !matches.length;
  return (
    <main className="view">
      <div className="listhead">
        <h2>Rate your matches</h2>
        <span className="progress">{matches.length ? `${rated} of ${matches.length} rated` : ""}</span>
      </div>
      {!!matches.length && (
        <div className="chiprow">
          <button className={`chip ${mode === "deck" ? "on" : ""}`} onClick={() => setMode("deck")}>
            {unrated.length ? `Showdown · ${unrated.length} left` : "Showdown"}
          </button>
          <button className={`chip ${mode === "all" ? "on" : ""}`} onClick={() => setMode("all")}>
            All ratings ({rated})
          </button>
        </div>
      )}
      {deckMode ? (
        <>
          <div className="deck">
            {!matches.length ? (
              <Empty title="No matches to rate yet" text="Names you both swipe right on show up here for the showdown." action={["Start swiping", () => go("swipe")]} />
            ) : !q.length ? (
              <Empty
                title="Showdown complete!"
                text={`You've rated every match. Names you and ${partnerName} both rate highly make the final shortlist.`}
                action={["See final shortlist", () => go("final")]}
              />
            ) : (
              q
                .slice(0, 2)
                .map((n, i) => (
                  <div
                    key={n.id}
                    ref={i === 0 ? cardRef : undefined}
                    className={`card${i === 0 ? " top" : ""}`}
                    style={{ cursor: "default", transform: i ? "translateY(12px) scale(.955)" : undefined, zIndex: 10 - i }}
                  >
                    <CardFace n={n} extra={i === 0 ? <div className="rstamp" ref={stampRef} /> : undefined} />
                  </div>
                ))
                .reverse()
            )}
          </div>
          {!!q.length && (
            <div>
              <div className="bigstars" onPointerLeave={() => !busy.current && setHover(0)}>
                {[1, 2, 3, 4, 5].map((k) => (
                  <button
                    key={k}
                    className={`bigstar ${k <= hover ? "on" : ""}`}
                    aria-label={`${k} star${k > 1 ? "s" : ""}`}
                    onPointerOver={(e) => e.pointerType === "mouse" && !busy.current && setHover(k)}
                    onClick={() => rate(k)}
                  >
                    ★
                  </button>
                ))}
              </div>
              <div className="ratectl">
                <button className="ctlbtn" disabled={!history.length} onClick={undo}>
                  ↶ Undo
                </button>
                <span>Not keen · · · Love it</span>
                <button className="ctlbtn" disabled={q.length < 2} onClick={skip}>
                  Skip ›
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="list">
          {[...matches]
            .sort((a, b) => (ratings[b.id]?.me ?? 0) - (ratings[a.id]?.me ?? 0))
            .map((n) => {
              const r = ratings[n.id] ?? {};
              return (
                <div className="item rate" key={n.id}>
                  <span className="dot" style={{ background: G[n.gender].c, marginTop: 10 }} />
                  <div className="info">
                    <div className="nm">{n.name}</div>
                    <div className="whostars">
                      <span>You</span>
                      <span className="stars">
                        {[1, 2, 3, 4, 5].map((k) => (
                          <button
                            key={k}
                            className={`star ${k <= (r.me ?? 0) ? "on" : ""}`}
                            aria-label={`${k} star${k > 1 ? "s" : ""}`}
                            onClick={() => onRate(n, r.me === k ? null : k)}
                          >
                            ★
                          </button>
                        ))}
                      </span>
                      <span>
                        {partnerName}: {r.partner ? <span className="mini">{stars(r.partner)}</span> : "not rated yet"}
                      </span>
                    </div>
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
  matches,
  ratings,
  min,
  partnerName,
  onMin,
  go,
}: {
  matches: NameCard[];
  ratings: Ratings;
  min: number;
  partnerName: string;
  onMin: (k: number) => void;
  go: (v: "swipe" | "rate") => void;
}) {
  const { geos, toast } = useUI();
  const items = finalNames(matches, ratings, min);
  const waiting = matches.filter((n) => ratings[n.id]?.me && !ratings[n.id]?.partner).length;
  const mine = matches.filter((n) => !ratings[n.id]?.me).length;
  return (
    <main className="view">
      <div className="listhead">
        <h2>Final shortlist</h2>
        {!!items.length && (
          <button
            className="iconbtn"
            onClick={() =>
              copy(
                items.map(({ n, r }, i) => `${i + 1}. ${n.name} — you ${stars(r.me)}, ${partnerName} ${stars(r.partner)}${n.pron ? ` (/${n.pron}/)` : ""}${n.meaning ? `: ${n.meaning}` : ""}`).join("\n"),
                toast,
                "Final shortlist"
              )
            }
          >
            Copy list
          </button>
        )}
      </div>
      <div className="chiprow">
        {[
          [5, "Both 5★"],
          [4, "Avg 4★ and up"],
          [3, "Avg 3★ and up"],
        ].map(([k, l]) => (
          <button key={k} className={`chip ${k === min ? "on" : ""}`} onClick={() => onMin(k as number)}>
            {l}
          </button>
        ))}
      </div>
      <div className="list">
        {!items.length ? (
          <Empty
            title="Nothing here yet"
            text={
              matches.length
                ? `Matches you both rate ${min === 5 ? "5★" : `${min}★ or higher on average`} appear here.${mine ? ` You have ${mine} still to rate.` : ""}${waiting ? ` ${partnerName} hasn't rated ${waiting} yet.` : ""}`
                : "Match some names first, then rate them."
            }
            action={mine ? ["Rate names", () => go("rate")] : matches.length ? undefined : ["Start swiping", () => go("swipe")]}
          />
        ) : (
          items.map(({ n, r }, i) => (
            <div className="item" key={n.id}>
              <span className="rank">{i + 1}</span>
              <div className="info">
                <div className="nm">{n.name}</div>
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
          ))
        )}
      </div>
    </main>
  );
}
