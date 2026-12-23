"use client";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { NameCard } from "@/lib/types";
import { haptic } from "@/lib/haptics";
import { spin } from "@/lib/mobile-motion";
import Blanket from "@/components/Blanket";
import Sky from "@/components/Sky";
import BigStars, { StarScale } from "./BigStars";
import { SpeakButton, localPop, popLine, useUI } from "./Card";

/**
 * Both of them liked it: the cot mobile comes back with their two initials, and goes for a spin.
 * The stars are right there: rating a name moves on to the next, or back to where they were.
 * One name when it happens live. Matches made while the member was away are counted first, then shown one by one.
 */
export default function MatchMoment({
  names,
  away,
  leaving,
  me,
  partner,
  partnerName,
  onSeen,
  onRate,
  onList,
  onClose,
}: {
  names: NameCard[];
  away: boolean;
  /** On its way out: the app underneath is already usable. */
  leaving: boolean;
  me: string;
  partner?: string | null;
  partnerName: string;
  /** Called as each name comes up. */
  onSeen: (ids: string[]) => void;
  onRate: (n: NameCard, stars: number) => void;
  /** Skip ahead to the whole list. */
  onList: () => void;
  onClose: () => void;
}) {
  const { geos, home } = useUI();
  const [at, setAt] = useState(away && names.length > 1 ? -1 : 0); // -1: the count, before the first name
  const [picked, setPicked] = useState(0); // the rating just given to this name
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    spin(520);
  }, []);

  const n = at < 0 ? undefined : names[at];
  const id = n?.id;
  useEffect(() => {
    if (id) onSeen([id]);
  }, [id, onSeen]);

  const many = names.length > 1;
  const last = at === names.length - 1;
  const heading = n ? n.name : `${names.length} new matches`;
  const pop = n && localPop(n.popularity ?? [], geos, home, 1)[0];
  const next = useCallback(() => {
    haptic([18, 60, 18]);
    setPicked(0);
    setAt((i) => i + 1);
  }, []);
  const rate = (k: number) => {
    if (!n || picked || leaving) return;
    haptic(k >= 4 ? 12 : 6);
    setPicked(k);
    onRate(n, k);
  };

  // long enough to see the stars land
  useEffect(() => {
    if (!picked) return;
    const t = setTimeout(last ? onClose : next, 750);
    return () => clearTimeout(t);
  }, [picked, last, next, onClose]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (leaving || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-5]$/.test(e.key)) rate(+e.key);
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });

  return (
    <div className={`match${leaving ? " leaving" : ""}`} inert={leaving} role="dialog" aria-modal="true" aria-label={n ? `It's a match: ${n.name}` : heading}>
      <div className="ob">
        <Sky me={me} partner={partner} />
        <Blanket screen={id ?? "count"}>
          <div className="obbody">
            <p className="kicker">{!n ? "While you were away" : many ? `Match ${at + 1} of ${names.length}` : "It's a match"}</p>
            <h1 ref={title} tabIndex={-1} style={{ "--len": heading.length } as CSSProperties}>
              {heading}
            </h1>
            {n ? (
              <>
                <div className="pron">
                  {n.pron && <span className="txt">/ {n.pron} /</span>}
                  <SpeakButton n={n} />
                </div>
                <p>{away && !many ? `You and ${partnerName} matched on this while you were away.` : `You and ${partnerName} both love this one.`}</p>
                {(n.meaning || pop) && (
                  <div className="facts">
                    {n.meaning && <div>Means “{n.meaning}”</div>}
                    {pop && <div>{popLine(pop, geos)}</div>}
                  </div>
                )}
              </>
            ) : (
              <p>There are more names you and {partnerName} both love.</p>
            )}
          </div>
          <div className="obfoot">
            {n ? (
              <>
                <BigStars value={picked} label={`Your rating for ${n.name}`} onPick={rate} />
                <StarScale />
                <button className="textbtn" onClick={last ? onClose : next}>
                  {!last ? "Skip for now" : away ? "Done" : "Keep swiping"}
                </button>
              </>
            ) : (
              <>
                <button className="btn block" onClick={next}>
                  Go through them
                </button>
                <button className="textbtn" onClick={onList}>
                  See them all in a list
                </button>
              </>
            )}
          </div>
        </Blanket>
      </div>
    </div>
  );
}
