"use client";
import { useState } from "react";
import { useClientValue } from "@/lib/use-client-value";
import { firstName } from "@/lib/types";
import { Bone } from "./Skeleton";

/** The invite link, with Share / Copy / Email. Nothing is sent until the person chooses to. */
export default function InviteShare({ token, inviteeName, inviteeEmail, myName }: { token: string; inviteeName?: string | null; inviteeEmail?: string | null; myName?: string | null }) {
  const origin = useClientValue(() => location.origin, "");
  const url = origin ? `${origin}/invite/${token}` : "";
  const canShare = useClientValue(() => typeof navigator.share === "function", false);
  const [copied, setCopied] = useState(false);

  const hi = inviteeName ? `Hi ${firstName(inviteeName)}! ` : "";
  const text = `${hi}I've started picking baby names on Namesake. Join me and we'll see which names we both love:`;
  const subject = `${firstName(myName) === "your partner" ? "Join me" : firstName(myName) + " invited you"} on Namesake`;

  return (
    <div className="stack">
      <div className="linkbox">{url || <Bone w="85%" h={13} />}</div>
      {canShare && (
        <button className="btn block" onClick={() => navigator.share({ title: "Namesake", text, url }).catch(() => {})}>
          Share invite
        </button>
      )}
      <div className="rowc" style={{ justifyContent: "stretch" }}>
        <button
          className={`btn ${canShare ? "ghost" : ""}`}
          style={{ flex: 1 }}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            } catch {}
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <a
          className="btn ghost"
          style={{ flex: 1 }}
          href={`mailto:${encodeURIComponent(inviteeEmail ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${text}\n\n${url}`)}`}
        >
          Email
        </a>
      </div>
    </div>
  );
}
