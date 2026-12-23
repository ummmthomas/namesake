import { Suspense } from "react";
import Loading from "@/components/Loading";
import { currentUser } from "@/lib/supabase/server";
import { firstName } from "@/lib/types";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import GoogleButton from "@/components/GoogleButton";
import AcceptInvite from "./AcceptInvite";
import Brand from "@/components/Brand";

async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { sb, user } = await currentUser();
  const { data } = await sb.rpc("invite_preview", { p_token: token });
  const inv = (data as { inviter_name: string | null; inviter_avatar: string | null; invitee_name: string | null; status: string }[] | null)?.[0];

  const who = inv?.inviter_name ?? "Someone";
  return (
    <div className="page">
      <Brand href="/" />
      {!inv ? (
        <>
          <div className="hero">
            <h1>Invite not found</h1>
            <p>This link doesn&apos;t match an invite. Ask whoever sent it for a new one.</p>
          </div>
          <div className="bottomcta">
            <Link className="btn block" href="/">
              Go to Namesake
            </Link>
          </div>
        </>
      ) : inv.status !== "open" ? (
        <>
          <div className="hero">
            <h1>This invite has {inv.status === "accepted" ? "already been used" : inv.status === "declined" ? "been declined" : "expired"}</h1>
            <p>Ask {firstName(who)} to send you a new one from Settings in Namesake.</p>
          </div>
          <div className="bottomcta">
            <Link className="btn block" href={user ? "/app" : "/"}>
              Go to Namesake
            </Link>
          </div>
        </>
      ) : (
        <>
          <div className="hero">
            <Avatar name={who} url={inv.inviter_avatar} size="lg" />
            <h1>
              {inv.invitee_name ? `${firstName(inv.invitee_name)}, ` : ""}
              {firstName(who)} wants to pick a baby name with you.
            </h1>
            <p>You&apos;ll each swipe through names on your own phone. When you both swipe right on the same one, it&apos;s a match.</p>
          </div>
          <div className="bottomcta">
            {user ? (
              <AcceptInvite token={token} inviterName={who} />
            ) : (
              <>
                <GoogleButton next={`/invite/${token}`} label="Sign in with Google to accept" />
                <p className="tip">You&apos;ll come straight back here once you&apos;ve signed in.</p>
              </>
            )}
          </div>
        </>
      )}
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
