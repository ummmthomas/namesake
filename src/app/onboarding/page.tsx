import { Suspense } from "react";
import Loading from "@/components/Loading";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { loadPairs } from "@/lib/pairs";
import Onboarding from "./Onboarding";

async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const sp = await searchParams;
  const { sb, user } = await currentUser();
  if (!user) redirect("/login?next=/onboarding");
  const [{ data: profile }, { data: invites }, pairs] = await Promise.all([
    sb.from("profiles").select("display_name, avatar_url").eq("id", user.id).single(),
    sb.rpc("my_pending_invites"),
    loadPairs(sb, user.id),
  ]);
  const adding = sp.new === "1";
  // already set up, and not adding another pair or returning from the contacts screen
  if (pairs.length && !adding && sp.step !== "contacts" && !(invites ?? []).length) redirect("/app");
  return (
    <Onboarding
      me={{ name: profile?.display_name ?? user.email ?? "", avatar: profile?.avatar_url ?? null }}
      invites={(invites ?? []) as { token: string; inviter_name: string | null; inviter_avatar: string | null }[]}
      startStep={sp.step === "contacts" ? "invite" : adding ? "invite" : "welcome"}
      contactsReturn={sp.step === "contacts"}
      hasPairs={pairs.length > 0}
    />
  );
}

export default function Page(props: PageProps<"/onboarding">) {
  return (
    <Suspense fallback={<Loading />}>
      <OnboardingPage {...props} />
    </Suspense>
  );
}
