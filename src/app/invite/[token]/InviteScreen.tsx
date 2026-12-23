import Link from "next/link";
import { firstName } from "@/lib/types";
import GoogleButton from "@/components/GoogleButton";
import Nursery from "@/components/Nursery";
import AcceptInvite from "./AcceptInvite";

export interface InvitePreview {
  inviter_name: string | null;
  inviter_avatar: string | null;
  invitee_name: string | null;
  status: string;
}

export default function InviteScreen({ inv, token, signedIn }: { inv?: InvitePreview; token: string; signedIn: boolean }) {
  const who = inv?.inviter_name ?? "Someone";
  const goHome = (href: string) => (
    <Link className="btn block" href={href}>
      Go to Namesake
    </Link>
  );

  if (!inv)
    return (
      <Nursery home="/" title="Invite not found" foot={goHome("/")}>
        <p>This link doesn&apos;t match an invite. Ask whoever sent it for a new one.</p>
      </Nursery>
    );

  if (inv.status !== "open")
    return (
      <Nursery
        home="/"
        partner={inv.inviter_name}
        title={`This invite has ${inv.status === "accepted" ? "already been used" : inv.status === "declined" ? "been declined" : "expired"}`}
        foot={goHome(signedIn ? "/app" : "/")}
      >
        <p>Ask {firstName(who)} to send you a new one from Settings in Namesake.</p>
      </Nursery>
    );

  return (
    <Nursery
      home="/"
      me={inv.invitee_name ?? ""}
      partner={inv.inviter_name}
      title={`${inv.invitee_name ? `${firstName(inv.invitee_name)}, ` : ""}${firstName(who)} wants to pick a baby name with you`}
      foot={
        signedIn ? (
          <AcceptInvite token={token} inviterName={who} />
        ) : (
          <>
            <GoogleButton next={`/invite/${token}`} label="Sign in with Google to accept" />
            <p className="tip">You&apos;ll come straight back here once you&apos;ve signed in.</p>
          </>
        )
      }
    >
      <p>You&apos;ll each swipe through names on your own phone. When you both swipe right on the same one, it&apos;s a match.</p>
    </Nursery>
  );
}
