"use client";
import { useState, type CSSProperties } from "react";

/** The five big stars you rate a name with. `value` is the rating just given, and holds them still while it shows. */
export default function BigStars({ value, label = "Your rating", onPick }: { value: number; label?: string; onPick: (stars: number) => void }) {
  const [hover, setHover] = useState(0);
  const lit = value || hover;
  return (
    <div className={`bigstars${value ? " set" : ""}`} role="group" aria-label={label} onPointerLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((k) => (
        <button
          key={k}
          className={`bigstar ${k <= lit ? "on" : ""}`}
          style={{ "--i": k } as CSSProperties}
          aria-label={`${k} star${k > 1 ? "s" : ""}`}
          onPointerOver={(e) => e.pointerType === "mouse" && !value && setHover(k)}
          onClick={() => {
            setHover(0);
            onPick(k);
          }}
        >
          ★
        </button>
      ))}
    </div>
  );
}

/** What the ends of the stars mean. */
export const StarScale = () => (
  <span className="scale" aria-hidden>
    Not keen <i /> Love it
  </span>
);
