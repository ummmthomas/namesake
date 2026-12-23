"use client";
import { useState } from "react";
import { useClientValue } from "@/lib/use-client-value";

export interface Picked {
  name: string;
  email: string;
}
// Contact Picker API (Chrome on Android); not in TypeScript's DOM lib yet.
type ContactsManager = { select(props: string[], opts?: { multiple?: boolean }): Promise<{ name?: string[]; email?: string[] }[]> };
const phonePicker = (): ContactsManager | null =>
  typeof navigator !== "undefined" && "contacts" in navigator ? ((navigator as unknown as { contacts: ContactsManager }).contacts) : null;

/**
 * Choose who to invite: by typing their name and email, or from the phone's own contact
 * picker where the browser has one.
 */
export default function PartnerPicker({ onPick }: { onPick: (p: Picked) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const hasPhonePicker = useClientValue(() => !!phonePicker(), false);

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <div className="stack">
      {hasPhonePicker && (
        <button
          className="btn ghost block"
          onClick={async () => {
            try {
              const [c] = await phonePicker()!.select(["name", "email"], { multiple: false });
              if (!c) return;
              setName(c.name?.[0] ?? "");
              setEmail(c.email?.[0] ?? "");
              if (!c.email?.[0]) setErr("That contact has no email address. Add one below, or share the invite link instead.");
            } catch {}
          }}
        >
          Choose from this phone&apos;s contacts
        </button>
      )}

      {hasPhonePicker && <div className="or">or type their details</div>}
      <input className="field" placeholder="Their first name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoCapitalize="words" enterKeyHint="next" />
      <input className="field" placeholder="Their email (optional)" type="email" inputMode="email" autoCapitalize="off" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" enterKeyHint="done" />
      {err && <p className="err">{err}</p>}
      <button className="btn block" disabled={!name.trim() || (!!email.trim() && !validEmail)} onClick={() => onPick({ name: name.trim(), email: email.trim() })}>
        Continue
      </button>
      <p className="tip">
        Adding their email means the invite also shows up for them when they sign in to Namesake with that Google account. You&apos;ll get a link to send them either way.
      </p>
    </div>
  );
}
