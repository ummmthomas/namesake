"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { firstName, type Geo } from "@/lib/types";
import { DEFAULT_PREFS, type Filters } from "@/lib/filters";
import Avatar from "@/components/Avatar";
import PartnerPicker, { type Picked } from "@/components/PartnerPicker";
import InviteShare from "@/components/InviteShare";
import { ChevronLeft } from "@/components/icons";
import { haptic } from "@/lib/haptics";
import Blanket from "@/components/Blanket";
import { Screen } from "@/components/Nursery";
import Sky from "@/components/Sky";
import FilterSteps from "./FilterSteps";

type Step = "welcome" | "link" | "invite" | "name" | "share" | "filters";
const STEP_INDEX: Record<Exclude<Step, "filters">, number> = { welcome: 0, link: 0, invite: 1, name: 2, share: 3 };
interface Invite {
  token: string;
  inviter_name: string | null;
  inviter_avatar: string | null;
}

/** Stands in for the database and page changes in the local preview at /preview. */
export interface Rehearsal {
  rpc: (fn: string, args: object) => Promise<{ data: unknown; error: { message: string } | null }>;
  save: (f: Filters) => Promise<{ error: { message: string } | null }>;
  leave: (href: string) => void;
}

export default function Onboarding({
  me,
  invites,
  startStep,
  joined,
  prefs = DEFAULT_PREFS,
  geos,
  hasPairs,
  rehearsal,
}: {
  me: { id: string; name: string; avatar: string | null };
  invites: Invite[];
  startStep: Step;
  /** The pair they just accepted an invite to, when starting at "filters". */
  joined?: { pairId: string; partner: string | null };
  /** Their filters for that pair so far. */
  prefs?: Filters;
  geos: Geo[];
  hasPairs: boolean;
  rehearsal?: Rehearsal;
}) {
  const router = useRouter();
  const rpc: Rehearsal["rpc"] = rehearsal?.rpc ?? (async (fn, args) => supabaseBrowser().rpc(fn, args));
  const leave = (href: string) => {
    if (rehearsal) return rehearsal.leave(href);
    router.push(href);
    router.refresh();
  };
  const [step, setStep] = useState<Step>(startStep);
  const [pending, setPending] = useState(invites);
  const [partner, setPartner] = useState<Picked | null>(null);
  const [pairName, setPairName] = useState("");
  const [token, setToken] = useState("");
  const [pairId, setPairId] = useState(joined?.pairId ?? "");
  const [joinedWith, setJoinedWith] = useState(joined?.partner ?? null); // set once they've accepted an invite
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [linkInput, setLinkInput] = useState("");
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [typing, setTyping] = useState(false); // makes room for the keyboard; held until the step changes so buttons don't move under a tap

  function go(next: Step, way: "fwd" | "back" = "fwd") {
    haptic(8);
    setErr("");
    setDir(way);
    setTyping(false);
    setStep(next);
  }

  async function accept({ token: t, inviter_name }: Invite) {
    setBusy(true);
    setErr("");
    const { data, error } = await rpc("accept_invite", { p_token: t });
    setBusy(false);
    if (error) return setErr(error.message);
    setPairId(data as string);
    setJoinedWith(inviter_name ?? "Someone");
    go("filters");
  }

  async function decline(t: string) {
    await rpc("decline_invite", { p_token: t });
    setPending((p) => p.filter((i) => i.token !== t));
  }

  async function createPairAndInvite() {
    if (!partner) return;
    setBusy(true);
    setErr("");
    const { data: made, error } = await rpc("create_pair", { p_name: pairName.trim() || null });
    if (error) {
      setErr(error.message);
      setBusy(false);
      return;
    }
    const { data: t, error: e2 } = await rpc("create_invite", { p_pair: made, p_email: partner.email || null, p_name: partner.name });
    setBusy(false);
    if (e2) return setErr(e2.message);
    setToken(t as string);
    setPairId(made as string);
    go("share");
  }

  const back: (() => void) | null =
    step === "link" ? () => go("welcome", "back")
    : step === "invite" ? () => (hasPairs && startStep !== "welcome" ? leave("/app") : go("welcome", "back"))
    : step === "name" ? () => go("invite", "back")
    : null;

  const inviteId = linkInput.match(/invite\/([\w-]+)/)?.[1];
  const openInvite = () => inviteId && leave(`/invite/${inviteId}`);
  const them = firstName(partner?.name);

  if (step === "filters")
    return (
      <FilterSteps
        me={me.name}
        partner={joinedWith ?? partner?.name}
        initial={prefs}
        geos={geos}
        onSave={rehearsal?.save ?? (async (f) => supabaseBrowser().from("member_prefs").upsert({ pair_id: pairId, user_id: me.id, ...f }))}
        onDone={() => leave(joinedWith ? "/app?matched=1" : "/app")}
        onBack={token ? () => go("share", "back") : undefined}
      />
    );

  return (
    <div className={`ob${typing ? " typing" : ""}`}>
      <Sky
        me={me.name}
        partner={partner?.name ?? (step === "welcome" ? pending[0]?.inviter_name : null)}
        steps={{ at: STEP_INDEX[step], of: 4 }}
      >
        {back && (
          <button className="iconbtn obback" aria-label="Back" onClick={back}>
            <ChevronLeft size={26} />
          </button>
        )}
      </Sky>

      <Blanket screen={step} way={dir} onFocus={(e) => e.target.matches(".field") && setTyping(true)}>
        {step === "welcome" && (
          <Screen
            title={pending.length === 1 && pending[0].inviter_name ? `${firstName(pending[0].inviter_name)} wants to find a name with you` : pending.length ? "You\u2019re invited to find a name" : `Hi ${me.name.trim() ? firstName(me.name) : "there"}, let\u2019s find a name`}
            foot={
              <>
                <button className={`btn block${pending.length ? " ghost" : ""}`} onClick={() => go("invite")}>
                  {pending.length ? "Start my own pair" : "Invite my partner"}
                </button>
                <button className="textbtn" onClick={() => go("link")}>
                  I have an invite link
                </button>
              </>
            }
          >
            <p>You each swipe through baby names on your own phone. When you both love one, it&apos;s a match.</p>
            {pending.map((i) => (
              <div className="invited" key={i.token}>
                <div className="prow">
                  <Avatar name={i.inviter_name} url={i.inviter_avatar} size="lg" />
                  <div className="grow">
                    <b>{i.inviter_name ?? "Someone"} invited you</b>
                    <small>to pick baby names together</small>
                  </div>
                </div>
                <div className="pairbtns">
                  <button className="btn ghost" disabled={busy} onClick={() => decline(i.token)}>
                    Not now
                  </button>
                  <button className="btn" disabled={busy} onClick={() => accept(i)}>
                    {busy ? "Pairing you up…" : "Pair up"}
                  </button>
                </div>
              </div>
            ))}
            {err && <p className="err" role="alert">{err}</p>}
          </Screen>
        )}

        {step === "link" && (
          <Screen
            title="Paste your invite link"
            foot={
              <button className="btn block" disabled={!inviteId} onClick={openInvite}>
                Open invite
              </button>
            }
          >
            <p>It&apos;s the link your partner sent you from Namesake.</p>
            <input
              className="field"
              type="url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              enterKeyHint="go"
              aria-label="Invite link"
              placeholder="Paste the link here"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && openInvite()}
            />
          </Screen>
        )}

        {step === "invite" && (
          <Screen title="Who are you picking names with?">
            <p>We only use this to address the invite. You send it yourself.</p>
            <PartnerPicker
              onPick={(p) => {
                setPartner(p);
                go("name");
              }}
            />
          </Screen>
        )}

        {step === "name" && partner && (
          <Screen
            title={`You & ${them}`}
            foot={
              <button className="btn block" disabled={busy} onClick={createPairAndInvite}>
                {busy ? "Setting up…" : "Create invite"}
              </button>
            }
          >
            <p>Give your pair a name if you like. It helps when you&apos;re in more than one.</p>
            <input
              className="field"
              aria-label="Pair name (optional)"
              placeholder={`e.g. Baby ${them} & ${firstName(me.name)}`}
              value={pairName}
              onChange={(e) => setPairName(e.target.value)}
              maxLength={40}
              enterKeyHint="done"
            />
            {err && <p className="err" role="alert">{err}</p>}
          </Screen>
        )}

        {step === "share" && partner && token && (
          <Screen
            title={`Send ${them} the invite`}
            foot={
              <button
                className="btn ghost block"
                onClick={() => go("filters")}
              >
                Choose my filters
              </button>
            }
          >
            <p>
              You&apos;ll be paired once they open it and sign in with Google.
              {partner.email ? ` It will also be waiting if they sign in as ${partner.email}.` : ""} You can start without them, and your likes will be saved.
            </p>
            <InviteShare token={token} inviteeName={partner.name} inviteeEmail={partner.email} myName={me.name} />
          </Screen>
        )}
      </Blanket>
    </div>
  );
}
