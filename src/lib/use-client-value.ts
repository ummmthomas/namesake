"use client";
import { useSyncExternalStore } from "react";

const noop = () => () => {};
/** A browser-only value: `fallback` while server rendering / hydrating, then `get()`. */
export function useClientValue<T>(get: () => T, fallback: T): T {
  return useSyncExternalStore(noop, get, () => fallback);
}
