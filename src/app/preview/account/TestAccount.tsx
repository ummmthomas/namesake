"use client";
import { useMemo, useState, useSyncExternalStore, type MouseEvent } from "react";
import NamesakeApp from "@/app/app/NamesakeApp";
import Dashboard from "@/app/analytics/Dashboard";
import HomeScreen from "@/app/HomeScreen";
import Onboarding, { type Rehearsal } from "@/app/onboarding/Onboarding";
import Settings from "@/app/settings/Settings";
import { AppSkeleton } from "@/components/Skeleton";
import { ORIGINS } from "@/lib/filters";
import { useClientValue } from "@/lib/use-client-value";
import type { RangeKey } from "@/lib/usage";
import { sampleUsage } from "../usage";
import { GEOS, testDatabase, type TestDatabase } from "./database";
import type { SampleName } from "./names";
import styles from "./account.module.css";

const inBrowser = () => true;

export default function TestAccount({ names }: { names: SampleName[] }) {
  // the account is kept in this browser, so there's nothing to show until we're in one
  return useClientValue(inBrowser, false) ? <Account names={names} /> : <AppSkeleton />;
}

function Account({ names }: { names: SampleName[] }) {
  const db = useMemo(() => testDatabase(names), [names]);
  useSyncExternalStore(db.watch, db.version, db.version);
  const [at, setAt] = useState(() => ({ href: db.activeId() ? "/app" : "/onboarding", visit: 0 }));
  const [home, setHome] = useState("ew");
  const [range, setRange] = useState<RangeKey>("30");
  const [note, setNote] = useState("");

  /** Every page change ends up here, so nothing leads to the real, signed-in app. */
  const visit = (href: string) => {
    setNote("");
    setAt((a) => ({ href, visit: a.visit + 1 }));
  };
  const tell = (problem: string | null, after?: () => void) => {
    setNote(problem ?? "");
    if (!problem) after?.();
  };
  /** Plays the match scene from anywhere. */
  const play = () => {
    const live = db.sam.match();
    if (live && at.href.startsWith("/app")) setNote("");
    else visit("/app");
  };
  const tools: Record<string, () => void> = {
    away: () => tell(db.sam.like(3), () => visit("/app")),
    live: () => tell(db.sam.like(1)),
    two: () => tell(db.sam.like(2)),
    rate: () => tell(db.sam.rate()),
    filter: () => tell(db.sam.filter()),
    recommend: () => tell(db.sam.recommend()),
    join: () => tell(db.sam.join()),
    app: () => visit("/app"),
    settings: () => visit("/settings"),
    analytics: () => visit("/analytics"),
    fresh: () => {
      db.startNew();
      visit("/onboarding");
    },
    used: () => {
      db.startUsed();
      visit("/app");
    },
  };

  return (
    <div className={styles.frame}>
      <div className={styles.tools}>
        <p role="status">{note || "Test account. Nothing here is real."}</p>
        <button onClick={play}>
          <span aria-hidden>▶</span> Play
        </button>
        <select aria-label="Where you are" value={home} onChange={(e) => setHome(e.target.value)}>
          {GEOS.map((g) => <option key={g.code} value={g.code}>In {g.label}</option>)}
          <option value="">Somewhere without charts</option>
        </select>
        <select aria-label="Test tools" value="" onChange={(e) => tools[e.target.value]?.()}>
          <option value="" disabled>Make something happen</option>
          <optgroup label="Sam">
            <option value="away">Sam matches 3 names while you’re away</option>
            <option value="live">Sam matches a name now</option>
            <option value="two">Sam matches 2 names at once</option>
            <option value="rate">Sam rates your matches</option>
            <option value="filter">Sam changes filters</option>
            <option value="recommend">Sam recommends a name</option>
            <option value="join">Sam joins your pair</option>
          </optgroup>
          <optgroup label="Go to">
            <option value="app">Names</option>
            <option value="settings">Settings</option>
            <option value="analytics">Analytics (made-up numbers)</option>
          </optgroup>
          <optgroup label="Start over">
            <option value="fresh">As a new member</option>
            <option value="used">As a member with matches</option>
          </optgroup>
        </select>
      </div>
      <div className={styles.stage}>
        <div
          className={styles.scroll}
          onClickCapture={(e: MouseEvent) => {
            const href = (e.target as Element).closest("a")?.getAttribute("href");
            if (!href?.startsWith("/")) return;
            e.preventDefault();
            e.stopPropagation();
            visit(href);
          }}
        >
          <Screen key={at.visit} db={db} href={at.href} home={home || undefined} visit={visit} range={range} onRange={setRange} />
        </div>
      </div>
    </div>
  );
}

function Screen({ db, href, home, visit, range, onRange }: { db: TestDatabase; href: string; home?: string; visit: (href: string) => void; range: RangeKey; onRange: (r: RangeKey) => void }) {
  const me = db.me();
  const pairs = db.pairs();
  const active = pairs.find((p) => p.id === db.activeId()) ?? pairs[0];
  const [startedWith] = useState(pairs.length);
  const [path, query = ""] = href.split("?");

  if (path === "/") return <HomeScreen />;
  if (path === "/settings") return <Settings me={me} pairs={pairs} stats={db.pairStats()} rehearsal={{ sb: db.client, leave: () => { db.startNew(); visit("/"); } }} />;
  if (path === "/analytics") return <Dashboard report={sampleUsage(range)} range={range} onRange={onRange} />;
  if (path === "/app" && active)
    return (
      <NamesakeApp
        key={active.id}
        me={me}
        pairs={pairs}
        activeId={active.id}
        geos={GEOS}
        home={home}
        origins={ORIGINS}
        justPaired={query === "matched=1"}
        rehearsal={db.client}
        leave={visit}
      />
    );

  const rehearsal: Rehearsal = {
    rpc: db.rpc,
    save: db.savePrefs,
    // any invite link counts as Sam's
    leave: (to) => (to.startsWith("/invite/") ? void db.rpc("accept_invite", { p_token: "from-sam" }).then(() => visit("/onboarding?pair=1")) : visit(to)),
  };
  const joined = query === "pair=1" && active ? { pairId: active.id, partner: active.partner?.display_name ?? null } : undefined;
  return (
    <Onboarding
      me={me}
      invites={db.invites()}
      geos={GEOS}
      startStep={joined ? "filters" : query === "new=1" ? "invite" : "welcome"}
      joined={joined}
      prefs={joined ? db.prefs() : undefined}
      hasPairs={startedWith > 0}
      rehearsal={rehearsal}
    />
  );
}
