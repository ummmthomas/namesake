"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { firstName } from "@/lib/types";
import Avatar from "@/components/Avatar";
import PartnerPicker, { type Picked } from "@/components/PartnerPicker";
import InviteShare from "@/components/InviteShare";
import Brand from "@/components/Brand";
import { ChevronLeft } from "@/components/icons";

type Step = "welcome" | "invite" | "name" | "share";
interface Invite {
  token: string;
  inviter_name: string | null;
  inviter_avatar: string | null;
}

export default function Onboarding({
  me,
  invites,
  startStep,
  contactsReturn,
  hasPairs,
}: {
  me: { name: string; avatar: string | null };
  invites: Invite[];
  startStep: Step;
  contactsReturn: boolean;
  hasPairs: boolean;
}) {
  const sb = supabaseBrowser();
  const router = useRouter();
  const [step, setStep] = useState<Step>(startStep);
  const [pending, setPending] = useState(invites);
  const [partner, setPartner] = useState<Picked | null>(null);
  const [pairName, setPairName] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [linkInput, setLinkInput] = useState("");

  async function accept(t: string) {
    setBusy(true);
    setErr("");
    const { error } = await sb.rpc("accept_invite", { p_token: t });
    if (error) {
      setErr(error.message);
      setBusy(false);
      return;
    }
    router.push("/app?matched=1");
    router.refresh();
  }

  async function decline(t: string) {
    await sb.rpc("decline_invite", { p_token: t });
    setPending((p) => p.filter((i) => i.token !== t));
  }

  async function createPairAndInvite() {
    if (!partner) return;
    setBusy(true);
    setErr("");
    const { data: pairId, error } = await sb.rpc("create_pair", { p_name: pairName.trim() || null });
    if (error) {
      setErr(error.message);
      setBusy(false);
      return;
    }
    const { data: t, error: e2 } = await sb.rpc("create_invite", { p_pair: pairId, p_email: partner.email || null, p_name: partner.name });
    setBusy(false);
    if (e2) return setErr(e2.message);
    setToken(t as string);
    setStep("share");
  }

  const stepIndex = { welcome: 0, invite: 1, name: 2, share: 3 }[step];

  return (
    <div className="page">
      <div className="navrow" style={{ marginBottom: 14 }}>
        <Brand />
        <div className="steps" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={stepIndex + 1} aria-label="Setup progress">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={i <= stepIndex ? "on" : ""} />
          ))}
        </div>
      </div>

      {step === "welcome" && (
        <>
          <div className="panel">
            <div className="prow" style={{ marginBottom: 12 }}>
              <Avatar name={me.name} url={me.avatar} size="lg" />
              <div className="grow">
                <h2 style={{ margin: 0 }}>Hi {firstName(me.name)}</h2>
                <small className="muted">Let&apos;s pair you up with your partner.</small>
              </div>
            </div>
            <p>
              Namesake works in pairs. You each swipe on your own phone, and a name only becomes a match when you both
              swipe right on it. You can be in more than one pair, say one with your partner and one with a sibling, and
              switch between them.
            </p>
          </div>

          {pending.map((i) => (
            <div className="panel" key={i.token}>
              <div className="prow" style={{ marginBottom: 12 }}>
                <Avatar name={i.inviter_name} url={i.inviter_avatar} size="lg" />
                <div className="grow">
                  <b>{i.inviter_name ?? "Someone"} invited you</b>
                  <small>to pick baby names together</small>
                </div>
              </div>
              <div className="btnstack">
                <button className="btn yes" disabled={busy} onClick={() => accept(i.token)}>
                  Accept and pair up
                </button>
                <button className="btn ghost" disabled={busy} onClick={() => decline(i.token)}>
                  Not now
                </button>
              </div>
            </div>
          ))}

          <div className="panel">
            <h2>{pending.length ? "Or start your own pair" : "Start a pair"}</h2>
            <p>Invite your partner from your contacts. You can start swiping straight away, and your likes will be waiting for them.</p>
            <button className="btn block" onClick={() => setStep("invite")}>
              Invite my partner
            </button>
          </div>

          <div className="panel">
            <h2>Got an invite link?</h2>
            <p>Paste the link your partner sent you.</p>
            <div className="stack">
              <input className="field" type="url" inputMode="url" autoCapitalize="off" autoCorrect="off" placeholder="Paste the link here" value={linkInput} onChange={(e) => setLinkInput(e.target.value)} />
              <button
                className="btn ghost block"
                disabled={!/invite\/[\w-]+/.test(linkInput)}
                onClick={() => router.push(`/invite/${linkInput.match(/invite\/([\w-]+)/)![1]}`)}
              >
                Open invite
              </button>
            </div>
          </div>
          {err && <p className="err">{err}</p>}
        </>
      )}

      {step === "invite" && (
        <div className="panel">
          <h2>Who are you picking names with?</h2>
          <p>Choose them from your contacts. We only use this to address your invite, and we never message anyone without you.</p>
          <PartnerPicker
            returnTo={`/onboarding?step=contacts${hasPairs ? "&new=1" : ""}`}
            autoLoad={contactsReturn}
            onPick={(p) => {
              setPartner(p);
              setStep("name");
            }}
          />
          {(hasPairs || startStep === "welcome") && (
            <button className="textbtn muted" style={{ marginTop: 8 }} onClick={() => (hasPairs ? router.push("/app") : setStep("welcome"))}>
              <ChevronLeft size={18} /> Back
            </button>
          )}
        </div>
      )}

      {step === "name" && partner && (
        <div className="panel">
          <h2>You &amp; {firstName(partner.name)}</h2>
          <p>Give this pair a name if you like. It helps when you&apos;re in more than one.</p>
          <div className="stack">
            <input
              className="field"
              placeholder={`e.g. Baby ${firstName(partner.name)} & ${firstName(me.name)}`}
              value={pairName}
              onChange={(e) => setPairName(e.target.value)}
              maxLength={40}
            />
            <button className="btn block" disabled={busy} onClick={createPairAndInvite}>
              {busy ? "Setting up…" : "Create invite"}
            </button>
            <button className="textbtn muted" onClick={() => setStep("invite")}>
              <ChevronLeft size={18} /> Choose someone else
            </button>
          </div>
          {err && <p className="err">{err}</p>}
        </div>
      )}

      {step === "share" && partner && token && (
        <>
          <div className="panel">
            <h2>Send {firstName(partner.name)} the invite</h2>
            <p>
              When they open the link and sign in with Google, you&apos;ll be paired.
              {partner.email ? ` It will also be waiting for them if they sign in as ${partner.email}.` : ""}
            </p>
            <InviteShare token={token} inviteeName={partner.name} inviteeEmail={partner.email} myName={me.name} />
          </div>
          <div className="panel">
            <h2>Start swiping</h2>
            <p>No need to wait. Your likes are saved, and matches appear as soon as {firstName(partner.name)} likes the same names.</p>
            <button
              className="btn block"
              onClick={() => {
                router.push("/app");
                router.refresh();
              }}
            >
              Go to my names
            </button>
          </div>
        </>
      )}
    </div>
  );
}
