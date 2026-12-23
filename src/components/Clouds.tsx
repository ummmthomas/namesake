"use client";
import { useLayoutEffect, useRef } from "react";

// When the first sky's looping animations began, so a later sky can pick up exactly where it left off.
let began: number | null = null;

/** Lines up every looping animation inside `el` with the skies before it. */
export function keepTime(el: HTMLElement) {
  const loops = el.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations === Infinity);
  if (began === null) began = Number(loops[0]?.startTime ?? document.timeline.currentTime ?? 0);
  else for (const a of loops) a.startTime = began;
}

/** Clouds by day, stars by night. They drift on across screens. Decorative. */
export default function Clouds() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => keepTime(ref.current!), []);
  return (
    <div className="drift" aria-hidden ref={ref}>
      <i />
      <i />
      <i />
    </div>
  );
}
