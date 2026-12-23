"use client";
import { useEffect, useMemo, useState } from "react";
import { useClientValue } from "@/lib/use-client-value";
import { signInWithGoogle, GoogleLogo } from "./GoogleButton";
import Avatar from "./Avatar";

export interface Picked {
  name: string;
  email: string;
}
interface Contact {
  name: string;
  email: string;
  photo?: string;
}

// Contact Picker API (Chrome on Android); not in TypeScript's DOM lib yet.
type ContactsManager = { select(props: string[], opts?: { multiple?: boolean }): Promise<{ name?: string[]; email?: string[] }[]> };
const phonePicker = (): ContactsManager | null =>
  typeof navigator !== "undefined" && "contacts" in navigator ? ((navigator as unknown as { contacts: ContactsManager }).contacts) : null;

/**
 * Choose who to invite: from Google Contacts (asks for the contacts permission the first
 * time), from the phone's contact picker where the browser has one, or by typing an email.
 */
export default function PartnerPicker({
  returnTo,
  autoLoad,
  onPick,
}: {
  returnTo: string;
  autoLoad?: boolean;
  onPick: (p: Picked) => void;
}) {
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [loading, setLoading] = useState(!!autoLoad);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const hasPhonePicker = useClientValue(() => !!phonePicker(), false);

  async function loadGoogle(askIfNeeded: boolean) {
    try {
      const res = await fetch("/api/contacts", { cache: "no-store" });
      if (res.status === 403) {
        if (askIfNeeded) await signInWithGoogle(returnTo, true);
        else {
          setLoading(false);
          setErr("Google didn't share your contacts. Try again, or type their details below.");
        }
        return;
      }
      const j = (await res.json()) as { contacts?: Contact[]; error?: string };
      if (!res.ok) throw new Error(j.error ?? "Couldn't load contacts");
      setContacts(j.contacts ?? []);
    } catch (e) {
      setErr((e as Error).message);
    }
    setLoading(false);
  }

  useEffect(() => {
    // returning from the Google consent screen
    // async load: state is only set after the fetch resolves
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (autoLoad) void loadGoogle(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoad]);

  const shown = useMemo(() => {
    if (!contacts) return [];
    const s = q.trim().toLowerCase();
    return (s ? contacts.filter((c) => c.name.toLowerCase().includes(s) || c.email.includes(s)) : contacts).slice(0, 200);
  }, [contacts, q]);

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <div className="stack">
      {!contacts && (
        <button
          className="gbtn"
          onClick={() => {
            setLoading(true);
            setErr("");
            void loadGoogle(true);
          }}
          disabled={loading}
        >
          <GoogleLogo />
          {loading ? "Loading your contacts…" : "Choose from Google Contacts"}
        </button>
      )}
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

      {contacts && (
        <div>
          <input className="field" type="search" enterKeyHint="search" placeholder={`Search ${contacts.length} contacts`} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="contacts">
            {shown.map((c) => (
              <button key={c.email} className="contact" onClick={() => onPick({ name: c.name, email: c.email })}>
                <Avatar name={c.name} url={c.photo} />
                <span className="who">
                  <b>{c.name}</b>
                  <small>{c.email}</small>
                </span>
              </button>
            ))}
            {!shown.length && <p className="tip" style={{ padding: "0 10px" }}>No contacts match. Type their details below instead.</p>}
          </div>
        </div>
      )}

      <div className="or">or type their details</div>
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
