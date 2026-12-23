import type { ReactNode } from "react";

// The brand's cut-out shapes, each drawn in an 80 by 80 box. They hang from the cot mobile and turn up in
// quiet moments in the app. Draw new ones here, in the felt colours, with a stitch and no outline.

export const HEART = "M40 69s-25-15.3-31.7-31C3.7 27 10.7 14 23.3 14c7 0 12 3.7 16.7 9.7C44.7 17.7 49.7 14 56.7 14c12.6 0 19.6 13 15 24C65 53.7 40 69 40 69z";
const STAR = "M40 12 50.6 27.4 68.5 32.7 57.1 47.6 57.6 66.3 40 60 22.4 66.3 22.9 47.6 11.5 32.7 29.4 27.4z";
export const CLOUD = "M22 60a15 15 0 0 1-1-30 20 20 0 0 1 38-3 16.5 16.5 0 0 1 1 33z";
const MOON = "M52 12a30 30 0 1 0 16 44A25 25 0 0 1 52 12z";

/** Running stitch just inside a felt shape's edge. */
const Stitch = ({ d, k = 0.82 }: { d: string; k?: number }) => (
  <path className="stitch" d={d} transform={`translate(40 41) scale(${k}) translate(-40 -41)`} />
);
const Letter = ({ children, y = 52 }: { children: ReactNode; y?: number }) => (
  <text className="letter" x="40" y={y} textAnchor="middle">
    {children}
  </text>
);
/** Two closed, sleepy eyes. */
const Eyes = ({ x, y, gap }: { x: number; y: number; gap: number }) => (
  <path className="eyes" d={`M${x - gap - 3} ${y}q3 3.5 6 0M${x + gap - 3} ${y}q3 3.5 6 0`} />
);

export const Star = ({ initial }: { initial: string }) => (
  <>
    <path d={STAR} fill="var(--peach)" stroke="var(--peach)" strokeWidth="11" strokeLinejoin="round" />
    <Stitch d={STAR} k={0.98} />
    <Letter y={51}>{initial}</Letter>
  </>
);
export const Cloud = ({ initial }: { initial: string | null }) =>
  initial ? (
    <g className="cloud">
      <path d={CLOUD} fill="#fff" />
      <Stitch d={CLOUD} />
      <Letter>{initial}</Letter>
    </g>
  ) : (
    <path className="vacant" d={CLOUD} />
  );
export const Heart = () => (
  <>
    <path d={HEART} fill="var(--rose)" />
    <Stitch d={HEART} />
  </>
);
export const Moon = () => (
  <>
    <path d={MOON} fill="var(--lilac)" stroke="var(--lilac)" strokeWidth="4" strokeLinejoin="round" />
    <Eyes x={27} y={42} gap={7} />
    <circle cx="17" cy="49" r="3.5" fill="var(--rose)" opacity=".7" />
    <circle cx="36" cy="49" r="3.5" fill="var(--rose)" opacity=".7" />
  </>
);
export const Duck = () => (
  <g transform="translate(-10)">
    <ellipse cx="68" cy="31" rx="9" ry="4.5" fill="#F2893D" />
    <path d="M8 40c6 5 12 5 20 3 6-2 11-4 13-9a16 16 0 1 1 25 5c5 17-6 31-26 31C20 70 8 58 8 40z" fill="var(--butter)" />
    <path className="stitch" d="M24 53c5 8 18 8 23-2" />
    <path className="eyes" d="M54 27q3 3.5 6 0" />
    <circle cx="52" cy="34" r="3.5" fill="#F2893D" opacity=".45" />
  </g>
);
export const Bunny = () => (
  <>
    <g fill="#FFF6F2">
      <ellipse cx="29" cy="21" rx="8" ry="19" transform="rotate(-9 29 21)" />
      <ellipse cx="51" cy="21" rx="8" ry="19" transform="rotate(9 51 21)" />
      <ellipse cx="40" cy="53" rx="25" ry="22" />
    </g>
    <ellipse cx="29" cy="22" rx="3.5" ry="12" fill="#FBC3CF" transform="rotate(-9 29 22)" />
    <ellipse cx="51" cy="22" rx="3.5" ry="12" fill="#FBC3CF" transform="rotate(9 51 22)" />
    <Eyes x={40} y={50} gap={10} />
    <ellipse cx="40" cy="57" rx="3" ry="2.2" fill="#E8718E" />
    <circle cx="23" cy="59" r="4" fill="#FBC3CF" />
    <circle cx="57" cy="59" r="4" fill="#FBC3CF" />
  </>
);

export const FELT = ["var(--peach)", "var(--mint)", "var(--butter)"];
/** A felt label with a whole name on it. */
export const NameTag = ({ name, felt }: { name: string; felt: string }) => {
  const w = name.length * 12 + 28;
  return (
    <>
      <rect x={40 - w / 2} y="12" width={w} height="46" rx="20" fill={felt} />
      <rect className="stitch" x={45 - w / 2} y="17" width={w - 10} height="36" rx="15" />
      <text className="letter tag" x="40" y="43" textAnchor="middle">
        {name}
      </text>
    </>
  );
};

const PIECES = { star: <Star initial="" />, heart: <Heart />, moon: <Moon />, duck: <Duck />, bunny: <Bunny /> };
export type FeltPiece = keyof typeof PIECES;

/** One piece swaying on its cord. Decorative: goes at the top of an empty state. */
export const Dangle = ({ piece }: { piece: FeltPiece }) => (
  <div className="dangle" aria-hidden>
    <svg viewBox="0 0 80 80">{PIECES[piece]}</svg>
  </div>
);
