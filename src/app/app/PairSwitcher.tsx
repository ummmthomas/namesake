"use client";
import { useState } from "react";
import Link from "next/link";
import { pairLabel, type PairView } from "@/lib/types";
import Avatar from "@/components/Avatar";
import Sheet from "@/components/Sheet";
import { CheckIcon, ChevronDown, GearIcon, PlusIcon } from "@/components/icons";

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
  return (
    <>
      <button className="pairbtn" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        <PairAvatars me={me} pair={active} />
        <span className="lbl">{pairLabel(active)}</span>
        <ChevronDown size={14} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Switch pair" title="Your pairs">
        <div className="menu">
          {pairs.map((p) => (
            <button
              key={p.id}
              aria-current={p.id === active.id}
              onClick={() => {
                setOpen(false);
                if (p.id !== active.id) onSwitch(p.id);
              }}
            >
              <PairAvatars me={me} pair={p} />
              <span className="grow">
                {pairLabel(p)}
                {!p.partner && <small>{p.invite ? "Invite sent" : "No partner yet"}</small>}
              </span>
              {p.id === active.id && <CheckIcon size={20} className="tick" />}
            </button>
          ))}
        </div>
        <div className="menugap" />
        <div className="menu">
          <Link href="/onboarding?new=1">
            <span className="ico">
              <PlusIcon size={18} />
            </span>
            <span className="grow">Start a new pair</span>
          </Link>
          <Link href="/settings">
            <span className="ico">
              <GearIcon size={18} />
            </span>
            <span className="grow">Settings</span>
          </Link>
        </div>
        <div className="menugap" />
      </Sheet>
    </>
  );
}
