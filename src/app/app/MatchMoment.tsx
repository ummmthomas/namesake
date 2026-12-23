"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import type { NameCard } from "@/lib/types";
import { spin } from "@/lib/mobile-motion";
import Blanket from "@/components/Blanket";
import Sky from "@/components/Sky";
import { SpeakButton, localPop, popLine, useUI } from "./Card";

/** Both of them liked it: the cot mobile comes back with their two initials, and goes for a spin. */
export default function MatchMoment({
  n,
  me,
  partner,
  partnerName,
  onRate,
  onClose,
}: {
  n: NameCard;
  me: string;
  partner?: string | null;
  partnerName: string;
  onRate: () => void;
  onClose: () => void;
}) {
  const { geos, home } = useUI();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    spin(520);
  }, []);
  const pop = localPop(n.popularity ?? [], geos, home, 1)[0];

  return (
    <div className="match" role="dialog" aria-modal="true" aria-label={`It's a match: ${n.name}`}>
      <div className="ob">
        <Sky me={me} partner={partner} />
        <Blanket screen="match">
          <div className="obbody">
            <p className="kicker">It&apos;s a match</p>
            <h1 ref={title} tabIndex={-1} style={{ "--len": n.name.length } as CSSProperties}>
              {n.name}
            </h1>
            <div className="pron">
              {n.pron && <span className="txt">/ {n.pron} /</span>}
              <SpeakButton n={n} />
            </div>
            <p>You and {partnerName} both love this one.</p>
            {(n.meaning || pop) && (
              <div className="facts">
                {n.meaning && <div>Means “{n.meaning}”</div>}
                {pop && <div>{popLine(pop, geos)}</div>}
              </div>
            )}
          </div>
          <div className="obfoot">
            <button className="btn block" onClick={onRate}>
              Rate it now
            </button>
            <button className="textbtn" onClick={onClose}>
              Keep swiping
            </button>
          </div>
        </Blanket>
      </div>
    </div>
  );
}
