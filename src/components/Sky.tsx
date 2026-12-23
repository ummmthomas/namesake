"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import Clouds, { keepTime } from "./Clouds";
import CotMobile from "./CotMobile";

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
  useLayoutEffect(() => keepTime(sky.current!), []); // the mobile sways in time too

  return (
    <div className="sky" ref={sky}>
      <Clouds />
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
