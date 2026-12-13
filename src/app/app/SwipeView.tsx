"use client";
import { useCallback, useEffect, useRef } from "react";
import type { NameCard } from "@/lib/types";
import { CardFace } from "./Card";

function setStamp(card: HTMLElement, dx: number) {
  const p = Math.min(Math.abs(dx) / 110, 1);
  (card.querySelector(".stamp.yes") as HTMLElement).style.opacity = String(dx > 0 ? p : 0);
  (card.querySelector(".stamp.no") as HTMLElement).style.opacity = String(dx < 0 ? p : 0);
}

export default function SwipeView({
  queue,
  loading,
  summary,
  canUndo,
  onDecide,
  onUndo,
  onFilters,
  onShowLikes,
  hasLikes,
}: {
  queue: NameCard[];
  loading: boolean;
  summary: string;
  canUndo: boolean;
  onDecide: (n: NameCard, yes: boolean) => void;
  onUndo: () => void;
  onFilters: () => void;
  onShowLikes: () => void;
  hasLikes: boolean;
}) {
  const topRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const decide = useCallback(
    (yes: boolean) => {
      const card = topRef.current;
      const n = queue[0];
      if (busy.current || !card || !n) return;
      busy.current = true;
      const dir = yes ? 1 : -1;
      setStamp(card, dir * 120);
      card.style.transition = "transform .38s ease-in, opacity .38s ease-in";
      card.style.transform = `translate(${dir * (innerWidth + 200)}px,-30px) rotate(${dir * 28}deg)`;
      card.style.opacity = "0";
      const rest = [...(deckRef.current?.querySelectorAll<HTMLElement>(".card:not(.top)") ?? [])].reverse();
      rest.forEach((c, i) => (c.style.transform = `translateY(${i * 12}px) scale(${1 - i * 0.045})`));
      setTimeout(() => {
        busy.current = false;
        onDecide(n, yes);
      }, 330);
    },
    [queue, onDecide]
  );

  // drag
  useEffect(() => {
    const card = topRef.current;
    if (!card) return;
    card.style.transform = "";
    card.style.opacity = "1";
    card.style.transition = "";
    let sx = 0, sy = 0, dx = 0, t0 = 0, dragging = false;
    const down = (e: PointerEvent) => {
      if (busy.current || (e.target as HTMLElement).closest("button")) return;
      dragging = true;
      sx = e.clientX; sy = e.clientY; t0 = Date.now(); dx = 0;
      card.setPointerCapture(e.pointerId);
      card.style.transition = "none";
      card.style.cursor = "grabbing";
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      dx = e.clientX - sx;
      const dy = e.clientY - sy;
      card.style.transform = `translate(${dx}px,${dy * 0.4}px) rotate(${dx / 16}deg)`;
      setStamp(card, dx);
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      card.style.cursor = "";
      const v = Math.abs(dx) / Math.max(Date.now() - t0, 1);
      if (Math.abs(dx) > 100 || (v > 0.6 && Math.abs(dx) > 40)) decide(dx > 0);
      else {
        card.style.transition = "transform .35s cubic-bezier(.2,.9,.3,1.25)";
        card.style.transform = "";
        setStamp(card, 0);
      }
    };
    card.addEventListener("pointerdown", down);
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerup", end);
    card.addEventListener("pointercancel", end);
    return () => {
      card.removeEventListener("pointerdown", down);
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerup", end);
      card.removeEventListener("pointercancel", end);
    };
  }, [queue, decide]);

  // keyboard
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,select,textarea") || document.querySelector(".sheet.open")) return;
      if (e.key === "ArrowRight") decide(true);
      if (e.key === "ArrowLeft") decide(false);
      if (e.key === "Backspace" || (e.key === "z" && (e.metaKey || e.ctrlKey))) onUndo();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [decide, onUndo]);

  const show = queue.slice(0, 3);
  return (
    <main className="view">
      <div className="summary">{summary}</div>
      <div className="deck" ref={deckRef}>
        {!show.length ? (
          <div className="empty">
            {loading ? (
              <p>Shuffling names…</p>
            ) : (
              <>
                <h2>That&apos;s every name!</h2>
                <p>You&apos;ve swiped through everything in these filters. Widen the filters to see more names, or reset your swipes in Settings.</p>
                <div className="rowc">
                  <button className="btn" onClick={onFilters}>Change filters</button>
                  {hasLikes && <button className="btn ghost" onClick={onShowLikes}>See my likes</button>}
                </div>
              </>
            )}
          </div>
        ) : (
          show
            .map((n, i) => (
              <div
                key={n.id}
                ref={i === 0 ? topRef : undefined}
                className={`card${i === 0 ? " top" : ""}`}
                style={{ transform: i ? `translateY(${i * 12}px) scale(${1 - i * 0.045})` : undefined, zIndex: 10 - i }}
              >
                <CardFace n={n} />
              </div>
            ))
            .reverse()
        )}
      </div>
      <div className="actions">
        <button className="act big" aria-label="No" disabled={!queue.length} onClick={() => decide(false)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="#4A4560" strokeWidth="2.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <button className="act small" aria-label="Undo" disabled={!canUndo} onClick={onUndo}>
          <svg viewBox="0 0 24 24" fill="none" stroke="#7A7385" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
          </svg>
        </button>
        <button className="act big" aria-label="Yes" disabled={!queue.length} onClick={() => decide(true)}>
          <svg viewBox="0 0 24 24" fill="#E2536C">
            <path d="M12 21s-7.5-4.6-9.5-9.3C1.1 8.4 3.2 4.5 7 4.5c2.1 0 3.6 1.1 5 2.9 1.4-1.8 2.9-2.9 5-2.9 3.8 0 5.9 3.9 4.5 7.2C19.5 16.4 12 21 12 21z" />
          </svg>
        </button>
      </div>
      <div className="hint">Swipe right for yes, left for no</div>
    </main>
  );
}
