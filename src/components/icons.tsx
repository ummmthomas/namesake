import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...p }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
      {children}
    </svg>
  );
}

export const HeartIcon = (p: P) => (
  <Svg {...p} stroke="none" fill="currentColor">
    <path d="M12 21s-7.5-4.6-9.5-9.3C1.1 8.4 3.2 4.5 7 4.5c2.1 0 3.6 1.1 5 2.9 1.4-1.8 2.9-2.9 5-2.9 3.8 0 5.9 3.9 4.5 7.2C19.5 16.4 12 21 12 21z" />
  </Svg>
);
export const CrossIcon = (p: P) => (
  <Svg strokeWidth="2.6" {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const UndoIcon = (p: P) => (
  <Svg strokeWidth="2.2" {...p}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
  </Svg>
);
export const SlidersIcon = (p: P) => (
  <Svg strokeWidth="2.2" {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Svg>
);
export const GearIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
  </Svg>
);
export const ChevronDown = (p: P) => (
  <Svg strokeWidth="2.6" {...p}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
);
export const ChevronRight = (p: P) => (
  <Svg strokeWidth="2.4" {...p}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);
export const ChevronLeft = (p: P) => (
  <Svg strokeWidth="2.6" {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);
export const SpeakerIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
    <path d="M16 8.5a4.5 4.5 0 010 7" />
  </Svg>
);
export const ShareIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 3v12M7.5 7.5L12 3l4.5 4.5" />
    <path d="M7 11H6a2 2 0 00-2 2v6a2 2 0 002 2h12a2 2 0 002-2v-6a2 2 0 00-2-2h-1" />
  </Svg>
);
export const PlusIcon = (p: P) => (
  <Svg strokeWidth="2.4" {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
export const CheckIcon = (p: P) => (
  <Svg strokeWidth="2.6" {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

/* tab bar: outline when idle, filled when on */
export const DeckIcon = ({ on, ...p }: P & { on?: boolean }) => (
  <Svg {...p}>
    <rect x="7" y="3.5" width="12" height="16" rx="3" transform="rotate(8 13 11.5)" fill={on ? "currentColor" : "none"} />
    <path d="M5.2 7.4 4.6 17a3 3 0 002.8 3.2l5.4.4" />
  </Svg>
);
export const MatchesIcon = ({ on, ...p }: P & { on?: boolean }) => (
  <Svg {...p}>
    <path d="M9.5 19S3.5 15.3 2 11.6C.9 9 2.6 6 5.6 6c1.6 0 2.8.9 3.9 2.3C10.6 6.9 11.8 6 13.4 6c3 0 4.7 3 3.6 5.6C15.5 15.3 9.5 19 9.5 19z" fill={on ? "currentColor" : "none"} />
    <path d="M17.6 4.8c.6-.5 1.2-.8 1.9-.8 2 0 3.2 2 2.4 3.8-.6 1.4-2.1 2.8-3.4 3.8" />
  </Svg>
);
export const StarIcon = ({ on, ...p }: P & { on?: boolean }) => (
  <Svg {...p}>
    <path d="M12 3.3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.7l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8L12 3.3z" fill={on ? "currentColor" : "none"} />
  </Svg>
);
export const RibbonIcon = ({ on, ...p }: P & { on?: boolean }) => (
  <Svg {...p}>
    <circle cx="12" cy="9" r="5.5" fill={on ? "currentColor" : "none"} />
    <path d="M8.5 13.3 7 21l5-2.6 5 2.6-1.5-7.7" />
  </Svg>
);
