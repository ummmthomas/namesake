import { Suspense } from "react";
import Loading from "@/components/Loading";
import { currentUser } from "@/lib/supabase/server";
import { firstName } from "@/lib/types";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import GoogleButton from "@/components/GoogleButton";
import AcceptInvite from "./AcceptInvite";

async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { sb, user } = await currentUser();
  const { data } = await sb.rpc("invite_preview", { p_token: token });
  const inv = (data as { inviter_name: string | null; inviter_avatar: string | null; invitee_name: string | null; status: string }[] | null)?.[0];

  const who = inv?.inviter_name ?? "Someone";
  return (
    <div className="page">
      <div className="brand">Name<span>sake</span></div>
      <div className="hero">
        {!inv ? (
          <>
            <h1>Invite not found</h1>
            <p>This link doesn&apos;t match an invite. Ask whoever sent it for a new one.</p>
            <Link className="btn" href="/">Go to Namesake</Link>
          </>
        ) : inv.status !== "open" ? (
          <>
            <h1>This invite has {inv.status === "accepted" ? "already been used" : inv.status === "declined" ? "been declined" : "expired"}</h1>
            <p>Ask {firstName(who)} to send you a new one from Settings in Namesake.</p>
            <Link className="btn" href={user ? "/app" : "/"}>Go to Namesake</Link>
          </>
        ) : (
          <>
            <Avatar name={who} url={inv.inviter_avatar} size="lg" />
            <h1>
              {inv.invitee_name ? `${firstName(inv.invitee_name)}, ` : ""}
              {firstName(who)} wants to pick a baby name <em>with you</em>.
            </h1>
            <p>
              You&apos;ll each swipe through names on your own phone. When you both swipe right on the same one,
              it&apos;s a match.
            </p>
            {user ? (
              <AcceptInvite token={token} inviterName={who} />
            ) : (
              <>
                <GoogleButton next={`/invite/${token}`} label="Sign in with Google to accept" />
                <p className="tip">We&apos;ll bring you straight back here once you&apos;ve signed in.</p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function Page(props: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<Loading />}>
      <InvitePage {...props} />
    </Suspense>
  );
}
