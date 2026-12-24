"use client";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import type { NameCard } from "@/lib/types";
import { haptic } from "@/lib/haptics";
import { CrossIcon, HeartIcon, SlidersIcon, UndoIcon } from "@/components/icons";
import { Bone, CardSkeleton } from "@/components/Skeleton";
import { Dangle } from "@/components/Felt";
import { CardFace } from "./Card";
import { useDeal } from "./useDeal";

const THRESHOLD = 100;

function setStamp(card: HTMLElement, dx: number) {
  const p = Math.min(Math.abs(dx) / THRESHOLD, 1);
  (card.querySelector(".stamp.yes") as HTMLElement).style.opacity = String(dx > 0 ? p : 0);
  (card.querySelector(".stamp.no") as HTMLElement).style.opacity = String(dx < 0 ? p : 0);
}

export default function SwipeView({
  queue,
  loading,
  filters,
  partnerFilters,
  left,
  canUndo,
  onDecide,
  onUndo,
  onFilters,
  onShowLikes,
  hasLikes,
  beside,
}: {
  queue: NameCard[];
  loading: boolean;
  filters: string; // empty until the member's own are loaded
  partnerFilters: string | null; // null when there's no partner to show, empty while loading
  left: string;
  canUndo: boolean;
  onDecide: (n: NameCard, yes: boolean) => void;
  onUndo: () => void;
  onFilters: () => void;
  onShowLikes: () => void;
  hasLikes: boolean;
  /** Goes next to the deck where there's room. */
  beside?: ReactNode;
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
      haptic(yes ? 12 : 6);
      const dir = yes ? 1 : -1;
      setStamp(card, dir * THRESHOLD);
      card.style.transition = "transform .36s ease-in, opacity .36s ease-in";
      card.style.transform = `translate(${dir * (innerWidth + 200)}px,-30px) rotate(${dir * 28}deg)`;
      card.style.opacity = "0";
      const rest = [...(deckRef.current?.querySelectorAll<HTMLElement>(".card:not(.top, .blank)") ?? [])].reverse();
      rest.forEach((c, i) => (c.style.transform = `translateY(${i * 10}px) scale(${1 - i * 0.04})`));
      setTimeout(() => {
        busy.current = false;
        onDecide(n, yes);
      }, 300);
    },
    [queue, onDecide]
  );

  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  }, [decide]);

  // drag: set up once per card, so details arriving for it can't interrupt a swipe
  const topId = queue[0]?.id;
  useEffect(() => {
    const card = topRef.current;
    if (!card) return;
    card.style.transform = "";
    card.style.opacity = "1";
    card.style.transition = "";
    let sx = 0, sy = 0, dx = 0, t0 = 0, dragging = false, armed = false;
    const down = (e: PointerEvent) => {
      if (busy.current || (e.target as HTMLElement).closest("button")) return;
      dragging = true;
      armed = false;
      sx = e.clientX; sy = e.clientY; t0 = Date.now(); dx = 0;
      card.setPointerCapture(e.pointerId);
      card.style.transition = "none";
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      dx = e.clientX - sx;
      const dy = e.clientY - sy;
      card.style.transform = `translate(${dx}px,${dy * 0.35}px) rotate(${dx / 18}deg)`;
      setStamp(card, dx);
      // a tick when the card crosses the line, like a detent
      const past = Math.abs(dx) > THRESHOLD;
      if (past !== armed) {
        armed = past;
        if (past) haptic(5);
      }
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      const v = Math.abs(dx) / Math.max(Date.now() - t0, 1);
      if (Math.abs(dx) > THRESHOLD || (v > 0.6 && Math.abs(dx) > 40)) decideRef.current(dx > 0);
      else {
        card.style.transition = "transform .45s cubic-bezier(.2,.9,.3,1.2)";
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
  }, [topId]);

  // keyboard
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,select,textarea") || document.querySelector(".sheet.open, .asheet.open, .match:not(.leaving)")) return;
      if (e.key === "ArrowRight") decide(true);
      if (e.key === "ArrowLeft") decide(false);
      if (e.key === "Backspace" || (e.key === "z" && (e.metaKey || e.ctrlKey))) onUndo();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [decide, onUndo]);

  const show = queue.slice(0, 3);
  const deal = useDeal(loading && !show.length, topId);
  return (
    <main className="view swiping">
      <button className="filterpill" onClick={onFilters} aria-label={filters ? `Filters: ${filters}. ${partnerFilters ? `${partnerFilters}. ` : ""}${left}` : "Filters"}>
        <SlidersIcon size={18} />
        <span className="what">
          <span>{filters || <Bone w="55%" />}</span>
          {partnerFilters !== null && <small>{partnerFilters || <Bone w="70%" h={11} />}</small>}
        </span>
        <span className="left">{left || <Bone w={64} />}</span>
      </button>
      <div className="deck" ref={deckRef}>
        {!show.length ? (
          !loading && (
            <div className="empty">
              <Dangle piece="moon" />
              <h2>That&apos;s every name</h2>
              <p>You&apos;ve seen everything these filters allow. Widen them for more names, or reset your passes in Settings.</p>
              <div className="btnstack">
                <button className="btn" onClick={onFilters}>
                  Change filters
                </button>
                {hasLikes && (
                  <button className="btn ghost" onClick={onShowLikes}>
                    See my likes
                  </button>
                )}
              </div>
            </div>
          )
        ) : (
          show
            .map((n, i) => (
              <div
                key={n.id}
                ref={i === 0 ? topRef : undefined}
                className={`card${i === 0 ? " top" : ""}${n.id === deal.dealt ? " dealt" : ""}`}
                style={{ transform: i ? `translateY(${i * 10}px) scale(${1 - i * 0.04})` : undefined, zIndex: 10 - i }}
                aria-hidden={i > 0}
              >
                <CardFace n={n} />
              </div>
            ))
            .reverse()
        )}
        {deal.blank && <CardSkeleton drop={deal.drop} leaving={deal.leaving} />}
      </div>
      <div className="actions">
        <button className="act big no" aria-label="Pass" disabled={!queue.length} onClick={() => decide(false)}>
          <CrossIcon size={28} />
        </button>
        <button className="act small" aria-label="Undo" disabled={!canUndo} onClick={onUndo}>
          <UndoIcon size={21} />
        </button>
        <button className="act big yes" aria-label="Like" disabled={!queue.length} onClick={() => decide(true)}>
          <HeartIcon size={30} />
        </button>
      </div>
      {/* keeps its space once hidden, so the deck doesn't jump after the first swipe */}
      <div className="hint" style={{ visibility: !canUndo && queue.length ? "visible" : "hidden" }}>
        <span className="bytouch">Swipe right if you like it, left to pass</span>
        <span className="bykeys">
          Drag the card, or press <kbd>←</kbd> to pass and <kbd>→</kbd> to like
        </span>
      </div>
      {beside}
    </main>
  );
}
