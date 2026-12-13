"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { pairLabel, type PairView } from "@/lib/types";
import Avatar from "@/components/Avatar";

export function PairAvatars({ me, pair }: { me: { name: string; avatar: string | null }; pair: PairView }) {
  return (
    <span className="avs">
      <Avatar name={me.name} url={me.avatar} />
      {pair.partner ? <Avatar name={pair.partner.display_name} url={pair.partner.avatar_url} /> : <Avatar ghost />}
    </span>
  );
}

export default function PairSwitcher({
  me,
  pairs,
  active,
  onSwitch,
}: {
  me: { name: string; avatar: string | null };
  pairs: PairView[];
  active: PairView;
  onSwitch: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <div className="pairsw" ref={ref}>
      <button className="pairbtn" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}>
        <PairAvatars me={me} pair={active} />
        <span className="lbl">{pairLabel(active)}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="menu" role="menu">
          {pairs.map((p) => (
            <button
              key={p.id}
              role="menuitem"
              className={p.id === active.id ? "on" : ""}
              onClick={() => {
                setOpen(false);
                if (p.id !== active.id) onSwitch(p.id);
              }}
            >
              <PairAvatars me={me} pair={p} />
              <span>
                {pairLabel(p)}
                {!p.partner && <small>{p.invite ? "Invite sent" : "No partner yet"}</small>}
              </span>
            </button>
          ))}
          <hr />
          <Link href="/onboarding?new=1" role="menuitem">
            <span className="av ghost">+</span> Start a new pair
          </Link>
          <Link href="/settings" role="menuitem">
            <span className="av ghost">⚙</span> Settings
          </Link>
        </div>
      )}
    </div>
  );
}
