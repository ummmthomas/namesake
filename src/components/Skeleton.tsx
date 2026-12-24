import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import Brand from "./Brand";
import { Dangle } from "./Felt";
import { ChevronDown, ChevronLeft, CrossIcon, DeckIcon, GearIcon, HeartIcon, MatchesIcon, PlusIcon, RibbonIcon, SlidersIcon, StarIcon, UndoIcon } from "./icons";

/** One placeholder shape. `w` and `h` take any CSS length; numbers are px. */
export function Bone({ w = "100%", h = 14, r = 7, style }: { w?: number | string; h?: number | string; r?: number | string; style?: CSSProperties }) {
  return <span className="bone" aria-hidden style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

/** Tells screen readers that what's inside is on its way. */
export function Loading({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div className={className} style={style} role="status" aria-busy="true" aria-label="Loading">
      {children}
    </div>
  );
}

/**
 * A card with no name on it yet: its hem is being sewn while a duck hangs over it. Goes inside a `.deck`.
 * `drop` lets the duck down from above; `leaving` pulls it back up, over the real card. See useDeal.ts.
 */
export function CardSkeleton({ drop, leaving }: { drop?: boolean; leaving?: boolean }) {
  const look = `card blank${drop ? " drop" : ""}${leaving ? " leaving" : ""}`;
  // one element throughout, so the duck leaves from wherever it had got to
  return (
    <div className={look} role={leaving ? undefined : "status"} aria-busy={!leaving} aria-label={leaving ? undefined : "Loading"} aria-hidden={leaving}>
      <svg className="sewing" aria-hidden>
        <rect width="100%" height="100%" rx="21" />
      </svg>
      <Dangle piece="duck" />
    </div>
  );
}

/** Stands in for a list of names. */
export function RowsSkeleton() {
  return (
    <Loading className="rows">
      {[38, 52, 30, 46, 34].map((w) => (
        <div className="item" key={w}>
          <Bone w={8} h={8} r="50%" style={{ alignSelf: "flex-start", marginTop: 11 }} />
          <div className="info">
            <Bone w={`${w}%`} h={22} />
            <Bone w={`${w + 34}%`} h={13} style={{ marginTop: 8 }} />
          </div>
          <Bone w={36} h={36} r="50%" />
        </div>
      ))}
    </Loading>
  );
}

/** Stands in for the member's own saved names in the recommend sheet. */
export function PicksSkeleton() {
  return (
    <Loading className="rows">
      {[34, 48, 40].map((w) => (
        <div className="pickrow" key={w}>
          <Bone w={24} h={24} r="50%" />
          <div className="info">
            <Bone w={`${w}%`} h={18} />
            <Bone w={`${w + 26}%`} h={12} style={{ marginTop: 7 }} />
          </div>
        </div>
      ))}
    </Loading>
  );
}

/** Stands in for what a name look-up finds. */
export function LookupSkeleton() {
  return (
    <Loading>
      <Bone w="85%" h={12} style={{ marginTop: 12 }} />
      <h3>Popularity</h3>
      <div className="facts">
        <Bone w="75%" />
        <Bone w="60%" style={{ marginTop: 10 }} />
      </div>
      <h3>Gender</h3>
      <div className="wrap">
        {[0, 1, 2].map((i) => (
          <Bone key={i} h={50} r={18} style={{ flex: 1 }} />
        ))}
      </div>
      {["Pronunciation", "Meaning", "Origin"].map((l) => (
        <div key={l}>
          <h3>{l}</h3>
          <Bone h={52} r={18} />
        </div>
      ))}
    </Loading>
  );
}

const TABS = [
  ["Swipe", DeckIcon],
  ["Matches", MatchesIcon],
  ["Rate", StarIcon],
  ["Shortlist", RibbonIcon],
] as const;

/** The whole app, before we know who's signed in. What never changes is drawn for real, so it doesn't move. */
export function AppSkeleton() {
  return (
    <div className="app waiting">
      <div className="drift" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <header className="topbar">
        <Brand />
        <span className="pairbtn">
          <span className="avs">
            <Bone w={30} h={30} r="50%" />
          </span>
          <Bone w={110} h={16} />
          <ChevronDown size={14} />
        </span>
        <div className="topactions" aria-hidden>
          <span className="iconbtn">
            <PlusIcon size={24} />
            <span className="wideonly">Recommend a name</span>
          </span>
          <span className="iconbtn">
            <GearIcon size={22} />
            <span className="wideonly">Settings</span>
          </span>
        </div>
      </header>
      <main className="view swiping">
        <div className="filterpill">
          <SlidersIcon size={18} />
          <span className="what">
            <span>
              <Bone w="55%" />
            </span>
            <small>
              <Bone w="70%" h={11} />
            </small>
          </span>
          <Bone w={64} />
        </div>
        <div className="deck">
          <CardSkeleton />
        </div>
        <div className="actions" aria-hidden>
          <button className="act big no" disabled>
            <CrossIcon size={28} />
          </button>
          <button className="act small" disabled>
            <UndoIcon size={21} />
          </button>
          <button className="act big yes" disabled>
            <HeartIcon size={30} />
          </button>
        </div>
        <div className="hint" style={{ visibility: "hidden" }}>
          &nbsp;
        </div>
        <aside className="sofar" aria-hidden />
      </main>
      <nav className="tabbar" aria-hidden>
        {TABS.map(([label, Icon], i) => (
          <button key={label} className={i ? "" : "on"} disabled>
            <Icon size={26} on={!i} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

const Cells = ({ widths }: { widths: number[] }) => (
  <div className="group">
    {widths.map((w) => (
      <div className="cell" key={w}>
        <Bone w={`${w}%`} h={16} />
      </div>
    ))}
  </div>
);

export function SettingsSkeleton() {
  return (
    <div className="page settings">
      <nav className="navbar">
        <Link className="textbtn" href="/app">
          <ChevronLeft size={22} /> Names
        </Link>
        <span className="title">Settings</span>
        <span />
      </nav>
      <Loading className="sections">
        <h3 className="ghead">Profile</h3>
        <div className="group">
          <div className="cell" style={{ paddingTop: 12, paddingBottom: 12 }}>
            <Bone w={60} h={60} r="50%" />
            <div className="grow">
              <Bone w="45%" h={17} />
              <Bone w="80%" h={13} style={{ marginTop: 8 }} />
            </div>
          </div>
          <div className="cell">
            <span>Your name</span>
            <Bone w="35%" h={16} style={{ marginLeft: "auto" }} />
          </div>
        </div>
        <h3 className="ghead">Pronunciation</h3>
        <Cells widths={[62, 44, 50]} />
        <h3 className="ghead">Your pairs</h3>
        <Cells widths={[56, 68, 40, 48]} />
      </Loading>
    </div>
  );
}
