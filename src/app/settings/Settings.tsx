"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { englishVoices, canSpeak, setVoicePref, speak } from "@/lib/speech";
import { firstName, pairLabel, type PairView } from "@/lib/types";
import { useClientValue } from "@/lib/use-client-value";
import Avatar from "@/components/Avatar";
import InviteShare from "@/components/InviteShare";
import { PairAvatars } from "../app/PairSwitcher";

type Me = { id: string; name: string; email: string; avatar: string | null; voice: string };
type Stats = Record<string, { swipes: number; likes: number; ratings: number }>;

/** A button that needs a second tap within 4 seconds to run. */
function ConfirmButton({ label, confirm, onConfirm, ghost }: { label: string; confirm: string; onConfirm: () => Promise<void>; ghost?: boolean }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      className={`btn ${armed || !ghost ? "danger" : "dangerghost"}`}
      disabled={busy}
      onClick={async () => {
        if (!armed) return setArmed(true);
        setBusy(true);
        await onConfirm();
        setBusy(false);
        setArmed(false);
      }}
    >
      {busy ? "Working…" : armed ? confirm : label}
    </button>
  );
}

function PairPanel({ me, pair, stats, onChanged, toast }: { me: Me; pair: PairView; stats: Stats[string]; onChanged: () => void; toast: (m: string) => void }) {
  const sb = supabaseBrowser();
  const [name, setName] = useState(pair.name ?? "");
  const [invite, setInvite] = useState(pair.invite);
  const partner = pair.partner ? firstName(pair.partner.display_name) : null;

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    const { error } = await fn();
    if (error) toast(error.message);
    else {
      toast(ok);
      onChanged();
    }
  };

  return (
    <div className="panel">
      <div className="prow" style={{ marginBottom: 12 }}>
        <PairAvatars me={{ name: me.name, avatar: me.avatar }} pair={pair} />
        <div className="grow">
          <b>{pairLabel(pair)}</b>
          <small>
            {partner ? `Paired with ${pair.partner!.display_name}` : invite ? `Invite sent${invite.invitee_name ? ` to ${invite.invitee_name}` : ""}` : "No partner yet"} · {stats.swipes} swipes, {stats.likes} likes
          </small>
        </div>
      </div>

      <div className="stack">
        <div className="rowc" style={{ flexWrap: "nowrap" }}>
          <input className="field" value={name} placeholder="Name this pair (optional)" maxLength={40} onChange={(e) => setName(e.target.value)} />
          <button
            className="btn ghost"
            disabled={name === (pair.name ?? "")}
            onClick={() => run(() => sb.from("pairs").update({ name: name.trim() || null }).eq("id", pair.id), "Pair renamed")}
          >
            Save
          </button>
        </div>

        {!pair.partner &&
          (invite ? (
            <>
              <InviteShare token={invite.token} inviteeName={invite.invitee_name} inviteeEmail={invite.invitee_email} myName={me.name} />
              <button
                className="restore muted"
                onClick={async () => {
                  const { error } = await sb.from("invites").delete().eq("token", invite.token);
                  if (error) return toast(error.message);
                  setInvite(null);
                  toast("Invite cancelled. The old link no longer works.");
                }}
              >
                Cancel this invite
              </button>
            </>
          ) : (
            <button
              className="btn block"
              onClick={async () => {
                const { data, error } = await sb.rpc("create_invite", { p_pair: pair.id });
                if (error) return toast(error.message);
                setInvite({ token: data as string, invitee_name: null, invitee_email: null });
              }}
            >
              Create an invite link
            </button>
          ))}
      </div>

      <div className="dangerzone">
        <h4>Danger zone</h4>
        <div className="drow">
          <div>
            <b>Reset passes</b>
            <p>See the names you swiped left on again. Your likes and matches stay.</p>
          </div>
          <ConfirmButton ghost label="Reset" confirm="Tap to confirm" onConfirm={() => run(() => sb.rpc("reset_my_swipes", { p_pair: pair.id, p_keep_likes: true }), "Passes reset")} />
        </div>
        <div className="drow">
          <div>
            <b>Reset my ratings</b>
            <p>Clear your {stats.ratings} star ratings in this pair. {partner ? `${partner}'s stay.` : ""}</p>
          </div>
          <ConfirmButton ghost label="Reset" confirm="Tap to confirm" onConfirm={() => run(() => sb.rpc("reset_my_ratings", { p_pair: pair.id }), "Ratings cleared")} />
        </div>
        <div className="drow">
          <div>
            <b>Reset all my swipes</b>
            <p>
              Delete all {stats.swipes} of your swipes in this pair, likes included, and start over. Matches with {partner ?? "your partner"} will disappear. This can&apos;t be undone.
            </p>
          </div>
          <ConfirmButton ghost label="Reset all" confirm="Tap to confirm" onConfirm={() => run(() => sb.rpc("reset_my_swipes", { p_pair: pair.id, p_keep_likes: false }), "All swipes reset")} />
        </div>
        <div className="drow">
          <div>
            <b>Leave this pair</b>
            <p>Deletes your swipes and ratings here and unpairs you{partner ? ` from ${partner}` : ""}. This can&apos;t be undone.</p>
          </div>
          <ConfirmButton label="Leave" confirm="Tap to leave" onConfirm={() => run(() => sb.rpc("leave_pair", { p_pair: pair.id }), "You left the pair")} />
        </div>
      </div>
    </div>
  );
}

export default function Settings({ me, pairs, stats }: { me: Me; pairs: PairView[]; stats: Stats }) {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [toastMsg, setToastMsg] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voice, setVoice] = useState(me.voice);
  const [name, setName] = useState(me.name);
  const hasSpeech = useClientValue(canSpeak, false);

  const toast = (m: string) => {
    setToastMsg(m);
    setTimeout(() => setToastMsg(""), 2200);
  };

  useEffect(() => {
    if (!canSpeak()) return;
    const load = () => setVoices(englishVoices());
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  return (
    <div className="page">
      <header className="top">
        <Link className="brand" href="/app">
          Name<span>sake</span>
        </Link>
        <Link className="iconbtn" href="/app">
          ‹ Back to names
        </Link>
      </header>

      <section className="sect">
        <h3>Profile</h3>
        <div className="panel">
          <div className="prow" style={{ marginBottom: 12 }}>
            <Avatar name={me.name} url={me.avatar} size="lg" />
            <div className="grow">
              <b>{me.name}</b>
              <small>Signed in with Google as {me.email}</small>
            </div>
          </div>
          <div className="rowc" style={{ flexWrap: "nowrap" }}>
            <input className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="Display name" />
            <button
              className="btn ghost"
              disabled={!name.trim() || name === me.name}
              onClick={async () => {
                const { error } = await sb.from("profiles").update({ display_name: name.trim() }).eq("id", me.id);
                toast(error ? error.message : "Name saved");
                router.refresh();
              }}
            >
              Save
            </button>
          </div>
          <button
            className="btn ghost block"
            style={{ marginTop: 10 }}
            onClick={async () => {
              await sb.auth.signOut();
              router.push("/");
              router.refresh();
            }}
          >
            Sign out
          </button>
        </div>
      </section>

      {hasSpeech && (
        <section className="sect">
          <h3>Pronunciation voice</h3>
          <div className="panel">
            <div className="rowc" style={{ flexWrap: "nowrap" }}>
              <select
                className="select"
                value={voice}
                onChange={async (e) => {
                  setVoice(e.target.value);
                  setVoicePref(e.target.value);
                  await sb.from("profiles").update({ voice: e.target.value }).eq("id", me.id);
                  speak("Saoirse", () => {}, toast);
                }}
              >
                <option value="">Automatic ({voices[0]?.name ?? "default"})</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} · {v.lang}
                  </option>
                ))}
              </select>
              <button className="iconbtn" onClick={() => speak("seersha", () => {}, toast)}>
                Test
              </button>
            </div>
            <p className="tip">
              Uses your device&apos;s built-in voices. On iPhone, a Premium or Enhanced English voice from Settings › Accessibility › Spoken Content › Voices sounds most natural.
            </p>
          </div>
        </section>
      )}

      <section className="sect">
        <h3>
          Your pairs
          <Link href="/onboarding?new=1" style={{ color: "var(--yes)", textTransform: "none", letterSpacing: 0, fontWeight: 700, fontSize: 13, textDecoration: "none" }}>
            + New pair
          </Link>
        </h3>
        {pairs.length ? (
          pairs.map((p) => <PairPanel key={p.id} me={me} pair={p} stats={stats[p.id] ?? { swipes: 0, likes: 0, ratings: 0 }} toast={toast} onChanged={() => router.refresh()} />)
        ) : (
          <div className="panel">
            <p>You&apos;re not in a pair right now.</p>
            <Link className="btn block" href="/onboarding?new=1">
              Start a pair
            </Link>
          </div>
        )}
      </section>

      <section className="sect">
        <h3>Account</h3>
        <div className="dangerzone" style={{ marginTop: 0 }}>
          <h4>Danger zone</h4>
          <div className="drow">
            <div>
              <b>Delete my account</b>
              <p>Removes you from every pair and permanently deletes your profile, swipes and ratings. This can&apos;t be undone.</p>
            </div>
            <ConfirmButton
              label="Delete"
              confirm="Tap to delete"
              onConfirm={async () => {
                const res = await fetch("/api/account", { method: "DELETE" });
                if (!res.ok) return toast(((await res.json()) as { error?: string }).error ?? "Couldn't delete account");
                router.push("/");
                router.refresh();
              }}
            />
          </div>
        </div>
      </section>

      <div className={`toast${toastMsg ? " show" : ""}`}>{toastMsg}</div>
    </div>
  );
}
