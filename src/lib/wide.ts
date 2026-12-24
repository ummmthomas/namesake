"use client";
import { useSyncExternalStore } from "react";

// Keep these in step with "wide screens" in globals.css.
const WIDE = "(min-width: 900px) and (min-height: 560px)";
const ROOMY = "(min-width: 1200px) and (min-height: 560px)";

/** When the blanket hangs down the side instead of lying along the bottom. */
export const isWide = () => matchMedia(WIDE).matches;

const watch = (changed: () => void) => {
  const q = matchMedia(ROOMY);
  q.addEventListener("change", changed);
  return () => q.removeEventListener("change", changed);
};
/** Whether there's room for a list and the name picked from it, side by side. */
export const useRoomy = () => useSyncExternalStore(watch, () => matchMedia(ROOMY).matches, () => false);
