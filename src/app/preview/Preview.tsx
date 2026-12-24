"use client";
import { useState, type MouseEvent, type ReactNode } from "react";
import Nursery from "@/components/Nursery";
import HomeScreen from "../HomeScreen";
import LoginScreen from "../login/LoginScreen";
import InviteScreen from "../invite/[token]/InviteScreen";
import Onboarding, { type Rehearsal } from "../onboarding/Onboarding";
import NamesakeApp from "../app/NamesakeApp";
import Settings from "../settings/Settings";
import Dashboard, { DashboardProblem } from "../analytics/Dashboard";
import type { RangeKey } from "@/lib/usage";
import { AppSkeleton } from "@/components/Skeleton";
import { sampleUsage } from "./usage";
import { GEOS, ME, PAIR, sampleClient } from "./sample";

const full = sampleClient();
const empty = sampleClient({ empty: true });
const back = sampleClient({ unseen: 3 });
const backOne = sampleClient({ unseen: 1 });
const app = (sb: typeof full) => <NamesakeApp me={ME} pairs={[PAIR]} activeId={PAIR.id} geos={GEOS} origins={["English", "Irish", "Scottish", "Welsh", "Cornish"]} justPaired={false} rehearsal={sb} />;
const SAM = { token: "sample", inviter_name: "Sam Sample", inviter_avatar: null };
const invite = (status: string) => ({ ...SAM, invitee_name: "Alex", status });

type Key = "home" | "login" | "loginError" | "welcome" | "invited" | "filters" | "invite" | "inviteIn" | "used" | "declined" | "expired" | "missing" | "app" | "appEmpty" | "appBack" | "appBackOne" | "appLoading" | "settings" | "analytics" | "analyticsEmpty" | "analyticsProblem" | "end";
const LABELS: Record<Key, string> = {
  home: "Home",
  login: "Sign in",
  loginError: "Sign in: error",
  welcome: "Onboarding",
  invited: "Onboarding: invited",
  filters: "Onboarding: filters",
  invite: "Invite: signed out",
  inviteIn: "Invite: signed in",
  used: "Invite: used",
  declined: "Invite: declined",
  expired: "Invite: expired",
  missing: "Invite: not found",
  app: "App",
  appEmpty: "App: nothing yet",
  appBack: "App: new matches",
  appBackOne: "App: one new match",
  appLoading: "App: loading",
  settings: "Settings",
  analytics: "Analytics",
  analyticsEmpty: "Analytics: nothing yet",
  analyticsProblem: "Analytics: problem",
  end: "End",
};

export default function Preview() {
  const [at, setAt] = useState<Key>("home");
  const [run, setRun] = useState(0); // remounts onboarding so it starts over
  const [range, setRange] = useState<RangeKey>("30");
  const show = (k: Key) => {
    setAt(k);
    setRun((r) => r + 1);
  };

  const rehearsal: Rehearsal = {
    rpc: async () => {
      await new Promise((r) => setTimeout(r, 500));
      return { data: "sample", error: null };
    },
    save: async () => {
      await new Promise((r) => setTimeout(r, 500));
      return { error: null };
    },
    leave: (href) => show(href.startsWith("/invite/") ? "inviteIn" : "end"),
  };

  // These screens' buttons would sign in or call the database: go to the next screen instead.
  const still = (screen: ReactNode, next: Key) => (
    <div
      onClickCapture={(e: MouseEvent) => {
        const hit = (e.target as Element).closest("a, button");
        if (!hit) return;
        e.preventDefault();
        e.stopPropagation();
        show(hit.matches(".brand") ? "home" : next);
      }}
    >
      {screen}
    </div>
  );

  const screens: Record<Key, () => ReactNode> = {
    home: () => still(<HomeScreen />, "welcome"),
    login: () => still(<LoginScreen next="/app" />, "welcome"),
    loginError: () => still(<LoginScreen next="/app" error="access_denied" />, "welcome"),
    welcome: () => <Onboarding geos={GEOS} me={ME} invites={[]} startStep="welcome" hasPairs={false} rehearsal={rehearsal} />,
    filters: () => <Onboarding geos={GEOS} me={ME} invites={[]} startStep="filters" joined={{ pairId: PAIR.id, partner: "Sam Sample" }} hasPairs rehearsal={rehearsal} />,
    invited: () => <Onboarding geos={GEOS} me={ME} invites={[SAM]} startStep="welcome" hasPairs={false} rehearsal={rehearsal} />,
    invite: () => still(<InviteScreen inv={invite("open")} token="sample" signedIn={false} />, "inviteIn"),
    inviteIn: () => still(<InviteScreen inv={invite("open")} token="sample" signedIn />, "filters"),
    used: () => still(<InviteScreen inv={invite("accepted")} token="sample" signedIn={false} />, "home"),
    declined: () => still(<InviteScreen inv={invite("declined")} token="sample" signedIn={false} />, "home"),
    expired: () => still(<InviteScreen inv={invite("expired")} token="sample" signedIn={false} />, "home"),
    missing: () => still(<InviteScreen token="sample" signedIn={false} />, "home"),
    app: () => app(full),
    appEmpty: () => app(empty),
    appBack: () => app(back),
    appBackOne: () => app(backOne),
    appLoading: () => <AppSkeleton />,
    settings: () => <Settings me={ME} pairs={[PAIR]} stats={{ [PAIR.id]: { swipes: 212, likes: 5, ratings: 2 } }} rehearsal={{ sb: full, leave: () => show("home") }} />,
    analytics: () => <Dashboard report={sampleUsage(range)} range={range} onRange={setRange} />,
    analyticsEmpty: () => <Dashboard report={sampleUsage(range, true)} range={range} onRange={setRange} />,
    analyticsProblem: () => <DashboardProblem>The database said: canceling statement due to statement timeout</DashboardProblem>,
    end: () =>
      still(
        <Nursery me="Alex" partner="Sam" title="End of the preview" foot={<button className="btn block">Start again</button>}>
          <p>From here, the real app opens on the swipe deck.</p>
        </Nursery>,
        "home"
      ),
  };

  return (
    <>
      <div key={`${at}${run}`}>{screens[at]()}</div>
      <select
        aria-label="Preview screen"
        value={at}
        onChange={(e) => show(e.target.value as Key)}
        style={{ position: "fixed", top: 14, right: 12, zIndex: 100, width: 118, height: 32, padding: "0 8px", border: 0, borderRadius: 16, fontSize: 13, background: "var(--card)", color: "var(--ink)" }}
      >
        {(Object.keys(LABELS) as Key[]).map((k) => (
          <option key={k} value={k}>
            {LABELS[k]}
          </option>
        ))}
      </select>
    </>
  );
}
