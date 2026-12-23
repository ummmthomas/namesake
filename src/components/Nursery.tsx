import type { ReactNode } from "react";
import type { Viewport } from "next";
import Blanket from "./Blanket";
import Brand from "./Brand";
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

export const NurseryLoading = () => <div className="ob" aria-busy="true" aria-label="Loading" />;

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
