"use client";
import { useLayoutEffect, useRef, type FocusEvent, type ReactNode } from "react";
import { spin, stillness } from "@/lib/mobile-motion";

const EASE = "cubic-bezier(.32,.72,0,1)"; // the sheet curve

// The screen that just left and where its sheet sat. Outside React, so moving between pages animates the
// same way as moving between steps.
let left: { screen: HTMLElement; at: number } | null = null;
let top: number | null = null;
let height = 0;

/**
 * The sheet each screen sits on. When `screen` changes, or another page's blanket replaces this one, the old
 * screen slides off as the new one slides on, the sheet glides to its new height and the mobile goes round.
 */
export default function Blanket({ screen, way = "fwd", onFocus, children }: { screen: string; way?: "fwd" | "back"; onFocus?: (e: FocusEvent) => void; children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  const step = useRef<HTMLDivElement>(null);
  const glide = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const now = step.current!;
    const old = left;
    left = null;
    if (old && old.screen !== now && performance.now() - old.at < 1500) {
      now.querySelector("h1")?.focus({ preventScroll: true }); // where a screen reader should pick up
      if (!stillness()) {
        const by = way === "fwd" ? 1 : -1;
        spin(by * 230);
        old.screen.classList.add("leaving");
        old.screen.inert = true;
        sheet.current!.append(old.screen);
        old.screen.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${by * -14}%)`, opacity: 0 }], { duration: 170, easing: "ease-in", fill: "forwards" }).onfinish = () => old.screen.remove();
        now.animate([{ transform: `translateX(${by * 26}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, delay: 130, easing: EASE, fill: "backwards" });
      }
    }
    return () => {
      left = { screen: now, at: performance.now() };
    };
    // `way` only matters at the moment the screen changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  // The sheet is as tall as its content: glide whenever that changes, but not when the window does.
  useLayoutEffect(() => {
    const el = sheet.current!;
    const watch = new ResizeObserver(() => {
      const to = el.offsetTop;
      const from = top;
      const sameWindow = height === window.innerHeight;
      top = to;
      height = window.innerHeight;
      if (from === null || !sameWindow || Math.abs(from - to) < 1 || stillness()) return;
      const midway = glide.current?.playState === "running" ? new DOMMatrix(getComputedStyle(el).transform).m42 : 0;
      glide.current?.cancel();
      glide.current = el.animate([{ transform: `translateY(${from + midway - to}px)` }, { transform: "none" }], { duration: 560, easing: EASE });
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  return (
    <div className="blanket" ref={sheet} onFocus={onFocus}>
      <div className="obstep" key={screen} ref={step}>
        {children}
      </div>
    </div>
  );
}
