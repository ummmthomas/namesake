"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import CotMobile from "./CotMobile";

// When the first sky's looping animations began, so a later sky can pick up exactly where it left off.
let began: number | null = null;

/** The sky and its turning cot mobile. `steps` threads progress beads on the cord. */
export default function Sky({
  me = "",
  partner,
  names,
  steps,
  children,
}: {
  me?: string;
  partner?: string | null;
  names?: string[];
  steps?: { at: number; of: number };
  children?: ReactNode;
}) {
  const sky = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const loops = sky.current!.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations === Infinity);
    if (began === null) began = Number(loops[0]?.startTime ?? document.timeline.currentTime ?? 0);
    else for (const a of loops) a.startTime = began;
  }, []);

  return (
    <div className="sky" ref={sky}>
      <div className="drift" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <CotMobile me={me} partner={partner} names={names} />
      {steps ? (
        <div className="beads" role="progressbar" aria-valuemin={1} aria-valuemax={steps.of} aria-valuenow={steps.at + 1} aria-label="Setup progress">
          {Array.from({ length: steps.of }, (_, i) => (
            <i key={i} className={i <= steps.at ? "on" : ""} />
          ))}
        </div>
      ) : (
        <div className="beads" aria-hidden />
      )}
      {children}
    </div>
  );
}
