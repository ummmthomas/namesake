import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { loadPairs } from "@/lib/pairs";
import { DEFAULT_PREFS } from "@/lib/filters";
import type { Geo, Prefs } from "@/lib/types";
import { NurseryLoading } from "@/components/Nursery";
import Onboarding from "./Onboarding";

async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const sp = await searchParams;
  const { sb, user } = await currentUser();
  if (!user) redirect("/login?next=/onboarding");
  const [{ data: profile }, { data: invites }, pairs, { data: geos }] = await Promise.all([
    sb.from("profiles").select("display_name, avatar_url").eq("id", user.id).single(),
    sb.rpc("my_pending_invites"),
    loadPairs(sb, user.id),
    sb.from("geos").select("code, label, flag, sort, first_year, last_year").not("first_year", "is", null).order("sort"),
  ]);
  const adding = sp.new === "1";

  // just accepted an invite: on to their filters for that pair
  const joined = typeof sp.filters === "string" ? pairs.find((p) => p.id === sp.filters) : undefined;
  if (sp.filters && !joined) redirect("/app");
  const { data: prefs } = joined ? await sb.from("member_prefs").select("*").eq("pair_id", joined.id).eq("user_id", user.id).maybeSingle() : { data: null };

  // already set up and not adding another pair
  if (pairs.length && !joined && !adding && !(invites ?? []).length) redirect("/app");
  return (
    <Onboarding
      me={{ id: user.id, name: profile?.display_name ?? user.email ?? "", avatar: profile?.avatar_url ?? null }}
      invites={(invites ?? []) as { token: string; inviter_name: string | null; inviter_avatar: string | null }[]}
      startStep={joined ? "filters" : adding ? "invite" : "welcome"}
      joined={joined && { pairId: joined.id, partner: joined.partner?.display_name ?? null }}
      prefs={{ ...DEFAULT_PREFS, ...(prefs as Prefs | null) }}
      geos={(geos ?? []) as Geo[]}
      hasPairs={pairs.length > 0}
    />
  );
}

export default function Page(props: PageProps<"/onboarding">) {
  return (
    <Suspense fallback={<NurseryLoading />}>
      <OnboardingPage {...props} />
    </Suspense>
  );
}
