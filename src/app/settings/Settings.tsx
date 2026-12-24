"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { englishVoices, canSpeak, deviceAccents, setVoicePref, speakName } from "@/lib/speech";
import { firstName, pairLabel, type PairView } from "@/lib/types";
import { useClientValue } from "@/lib/use-client-value";
import Avatar from "@/components/Avatar";
import InviteShare from "@/components/InviteShare";
import { PairAvatars } from "../app/PairSwitcher";
import { ActionSheet } from "@/components/Sheet";
import { ChevronLeft, ChevronRight } from "@/components/icons";

type Me = { id: string; name: string; email: string; avatar: string | null; voice: string };
/** Stands in for the database, and for leaving the account, in the local previews. */
type Rehearsal = { sb: ReturnType<typeof supabaseBrowser>; leave: () => void };
type Stats = Record<string, { swipes: number; likes: number; ratings: number }>;

const SAMPLES = [
  { name: "Edith", origin: "English", pron: "EE-dith", say: null, curated: true, geos: [] },
  { name: "Saoirse", origin: "Irish", pron: "SEER-sha", say: null, curated: true, geos: [] },
  { name: "Hamish", origin: "Scottish", pron: "HAY-mish", say: null, curated: true, geos: [] },
  { name: "Rhys", origin: "Welsh", pron: "REESS", say: "reese", curated: true, geos: [] },
];

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

type Confirm = { title: string; message: string; label: string; run: () => Promise<void> | void } | null;

function PairSection({
  me,
  pair,
  stats,
  onChanged,
  toast,
  confirm,
  sb,
}: {
  me: Me;
  pair: PairView;
  stats: Stats[string];
  onChanged: () => void;
  toast: (m: string) => void;
  confirm: (c: Confirm) => void;
  sb: Rehearsal["sb"];
}) {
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
  const saveName = () => {
    if (name === (pair.name ?? "")) return;
    void run(() => sb.from("pairs").update({ name: name.trim() || null }).eq("id", pair.id), "Pair renamed");
  };

  return (
    <>
      <div className="group">
        <div className="cell" style={{ paddingTop: 12, paddingBottom: 12 }}>
          <PairAvatars me={{ name: me.name, avatar: me.avatar }} pair={pair} />
          <div className="grow">
            <b>{pairLabel(pair)}</b>
            <small>
              {partner ? `Paired with ${pair.partner!.display_name}` : invite ? `Invite sent${invite.invitee_name ? ` to ${invite.invitee_name}` : ""}` : "No partner yet"}.{" "}
              {count(stats.swipes, "swipe")}, {count(stats.likes, "like")}
            </small>
          </div>
        </div>
        <label className="cell">
          <span>Pair name</span>
          <input
            className="inline"
            value={name}
            placeholder="Optional"
            maxLength={40}
            enterKeyHint="done"
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
        {!pair.partner &&
          (invite ? (
            <>
              <div className="pad">
                <InviteShare token={invite.token} inviteeName={invite.invitee_name} inviteeEmail={invite.invitee_email} myName={me.name} />
              </div>
              <button
                className="cell danger"
                onClick={() =>
                  confirm({
                    title: "Cancel this invite?",
                    message: "The link you sent will stop working. You can create a new one afterwards.",
                    label: "Cancel invite",
                    run: async () => {
                      const { error } = await sb.from("invites").delete().eq("token", invite.token);
                      if (error) return toast(error.message);
                      setInvite(null);
                      toast("Invite cancelled");
                    },
                  })
                }
              >
                Cancel invite
              </button>
            </>
          ) : (
            <button
              className="cell action"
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

      <div className="group">
        <button
          className="cell danger"
          onClick={() =>
            confirm({
              title: "Reset passes?",
              message: "Names you swiped left on will come back. Your likes and matches stay.",
              label: "Reset passes",
              run: () => run(() => sb.rpc("reset_my_swipes", { p_pair: pair.id, p_keep_likes: true }), "Passes reset"),
            })
          }
        >
          Reset passes
        </button>
        <button
          className="cell danger"
          onClick={() =>
            confirm({
              title: "Reset your ratings?",
              message: `Clears your ${count(stats.ratings, "star rating")} in this pair.${partner ? ` ${partner}'s stay.` : ""}`,
              label: "Reset my ratings",
              run: () => run(() => sb.rpc("reset_my_ratings", { p_pair: pair.id }), "Ratings cleared"),
            })
          }
        >
          Reset my ratings
        </button>
        <button
          className="cell danger"
          onClick={() =>
            confirm({
              title: "Reset all your swipes?",
              message: `Deletes every swipe you've made in this pair (${stats.swipes}), likes included. Matches with ${partner ?? "your partner"} will disappear. This can't be undone.`,
              label: "Reset all swipes",
              run: () => run(() => sb.rpc("reset_my_swipes", { p_pair: pair.id, p_keep_likes: false }), "All swipes reset"),
            })
          }
        >
          Reset all my swipes
        </button>
        <button
          className="cell danger"
          onClick={() =>
            confirm({
              title: "Leave this pair?",
              message: `Deletes your swipes and ratings here and unpairs you${partner ? ` from ${partner}` : ""}. This can't be undone.`,
              label: "Leave pair",
              run: () => run(() => sb.rpc("leave_pair", { p_pair: pair.id }), "You left the pair"),
            })
          }
        >
          Leave this pair
        </button>
      </div>
    </>
  );
}

export default function Settings({ me, pairs, stats, rehearsal }: { me: Me; pairs: PairView[]; stats: Stats; rehearsal?: Rehearsal }) {
  const sb = rehearsal?.sb ?? supabaseBrowser();
  const router = useRouter();
  const [toastMsg, setToastMsg] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [voice, setVoice] = useState(me.voice);
  const [name, setName] = useState(me.name);
  const [ask, setAsk] = useState<Confirm>(null);
  const [asked, setAsked] = useState<Confirm>(null); // keeps the text while the sheet slides away
  const hasSpeech = useClientValue(canSpeak, false);

  const toast = (m: string) => {
    setToastMsg(m);
    setTimeout(() => setToastMsg(""), 2200);
  };
  const confirm = (c: Confirm) => {
    setAsk(c);
    if (c) setAsked(c);
  };

  useEffect(() => {
    if (!canSpeak()) return;
    const load = () => {
      const have = deviceAccents();
      setVoices(englishVoices());
      setMissing(have.size ? ([["ie", "Irish"], ["sct", "Scottish"], ["cy", "Welsh"]] as const).filter(([a]) => !have.has(a)).map(([, l]) => l) : []);
    };
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  const saveName = async () => {
    if (!name.trim() || name === me.name) return setName(name.trim() || me.name);
    const { error } = await sb.from("profiles").update({ display_name: name.trim() }).eq("id", me.id);
    toast(error ? error.message : "Name saved");
    router.refresh();
  };

  return (
    <div className="page settings">
      <nav className="navbar">
        <Link className="textbtn" href="/app">
          <ChevronLeft size={22} /> Names
        </Link>
        <span className="title">Settings</span>
        <span />
      </nav>

      <h3 className="ghead">Profile</h3>
      <div className="group">
        <div className="cell" style={{ paddingTop: 12, paddingBottom: 12 }}>
          <Avatar name={me.name} url={me.avatar} size="lg" />
          <div className="grow">
            <b>{me.name}</b>
            <small>Signed in with Google as {me.email}</small>
          </div>
        </div>
        <label className="cell">
          <span>Your name</span>
          <input
            className="inline"
            value={name}
            maxLength={60}
            enterKeyHint="done"
            autoComplete="given-name"
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
      </div>

      {hasSpeech && (
        <>
          <h3 className="ghead">Pronunciation</h3>
          <div className="group">
            <label className="cell">
              <span>English voice</span>
              <select
                className="inline"
                value={voice}
                onChange={async (e) => {
                  setVoice(e.target.value);
                  setVoicePref(e.target.value);
                  await sb.from("profiles").update({ voice: e.target.value }).eq("id", me.id);
                  speakName(SAMPLES[0], () => {}, toast);
                }}
              >
                <option value="">Automatic</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
              <ChevronRight size={16} className="chev" />
            </label>
            {SAMPLES.map((n) => (
              <button key={n.name} className="cell action" onClick={() => speakName(n, () => {}, toast)}>
                Hear {n.name} ({n.origin})
              </button>
            ))}
          </div>
          <p className="gfoot">
            Names are read in the accent they come from, and your chosen voice reads the English ones.
            {missing.length > 0 && ` This device has no ${missing.join(" or ")} voice, so those names use another accent.`} On iPhone, you can add voices in Settings ›
            Accessibility › Spoken Content › Voices. Premium and Enhanced ones sound most natural.
          </p>
        </>
      )}

      {pairs.length ? (
        pairs.map((p, i) => (
          <section key={p.id} className="sections">
            {i === 0 ? (
              <h3 className="ghead">
                Your pairs
                <Link className="textbtn" href="/onboarding?new=1">
                  New pair
                </Link>
              </h3>
            ) : (
              <div className="ghead" aria-hidden />
            )}
            <PairSection sb={sb} me={me} pair={p} stats={stats[p.id] ?? { swipes: 0, likes: 0, ratings: 0 }} toast={toast} confirm={confirm} onChanged={() => router.refresh()} />
          </section>
        ))
      ) : (
        <>
          <h3 className="ghead">Your pairs</h3>
          <div className="group">
            <div className="cell">
              <span className="muted">You&apos;re not in a pair right now.</span>
            </div>
            <Link className="cell action" href="/onboarding?new=1">
              Start a pair
            </Link>
          </div>
        </>
      )}

      <h3 className="ghead">Account</h3>
      <div className="group">
        <button
          className="cell"
          onClick={async () => {
            if (rehearsal) return rehearsal.leave();
            await sb.auth.signOut();
            router.push("/");
            router.refresh();
          }}
        >
          Sign out
        </button>
        <button
          className="cell danger"
          onClick={() =>
            confirm({
              title: "Delete your account?",
              message: "Removes you from every pair and permanently deletes your profile, swipes and ratings. This can't be undone.",
              label: "Delete account",
              run: async () => {
                if (rehearsal) return rehearsal.leave();
                const res = await fetch("/api/account", { method: "DELETE" });
                if (!res.ok) return toast(((await res.json()) as { error?: string }).error ?? "Couldn't delete account");
                router.push("/");
                router.refresh();
              },
            })
          }
        >
          Delete my account
        </button>
      </div>

      <ActionSheet
        open={!!ask}
        title={asked?.title}
        message={asked?.message}
        actions={asked ? [{ label: asked.label, destructive: true, onSelect: asked.run }] : []}
        onClose={() => setAsk(null)}
      />
      <div className={`toast${toastMsg ? " show" : ""}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
    </div>
  );
}
