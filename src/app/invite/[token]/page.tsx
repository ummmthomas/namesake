import { Suspense } from "react";
import { currentUser } from "@/lib/supabase/server";
import { NurseryLoading, skyViewport } from "@/components/Nursery";
import InviteScreen, { type InvitePreview } from "./InviteScreen";

export const viewport = skyViewport;

async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { sb, user } = await currentUser();
  const { data } = await sb.rpc("invite_preview", { p_token: token });
  const inv = (data as InvitePreview[] | null)?.[0];

  return <InviteScreen inv={inv} token={token} signedIn={!!user} />;
}

export default function Page(props: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<NurseryLoading />}>
      <InvitePage {...props} />
    </Suspense>
  );
}
