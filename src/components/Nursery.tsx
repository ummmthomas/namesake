import type { ReactNode } from "react";
import type { Viewport } from "next";
import Blanket from "./Blanket";
import Brand from "./Brand";
import { Bone, Loading } from "./Skeleton";
import Sky from "./Sky";

/** Matches the browser's chrome to the sky; everything else is inherited from the root layout. */
export const skyViewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#CFE4F8" },
    { media: "(prefers-color-scheme: dark)", color: "#26305F" },
  ],
};

/** One screen on the blanket: a scrolling body, with its actions pinned in thumb reach. */
export function Screen({ title, children, foot }: { title: ReactNode; children?: ReactNode; foot?: ReactNode }) {
  return (
    <>
      <div className="obbody">
        <h1 tabIndex={-1}>{title}</h1>
        {children}
      </div>
      {foot && <div className="obfoot">{foot}</div>}
    </>
  );
}

/**
 * Stands in for any screen in this look. Plain markup, not Sky and Blanket: those carry their motion over from
 * the last screen, and this shouldn't count as one.
 */
export const NurseryLoading = () => (
  <div className="ob waiting">
    <div className="sky">
      <div className="drift" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className="beads" aria-hidden />
      <div className="obbrand">
        <Brand />
      </div>
    </div>
    <div className="blanket">
      <Loading className="obstep">
        <div className="obbody">
          <Bone w="88%" h={32} r={12} />
          <Bone w="56%" h={32} r={12} style={{ margin: "8px 0 18px" }} />
          <Bone h={15} />
          <Bone w="92%" h={15} style={{ marginTop: 9 }} />
          <Bone w="64%" h={15} style={{ marginTop: 9 }} />
        </div>
        <div className="obfoot">
          <Bone h={54} r={999} />
        </div>
      </Loading>
    </div>
  </div>
);

/** A single-screen page in the onboarding look: home, sign-in and invites. */
export default function Nursery({
  me,
  partner,
  names,
  home,
  ...screen
}: {
  me?: string;
  partner?: string | null;
  names?: string[];
  home?: string;
  title: ReactNode;
  children?: ReactNode;
  foot?: ReactNode;
}) {
  return (
    <div className="ob">
      <Sky me={me} partner={partner} names={names}>
        <div className="obbrand">
          <Brand href={home} />
        </div>
      </Sky>
      <Blanket screen="only">
        <Screen {...screen} />
      </Blanket>
    </div>
  );
}
