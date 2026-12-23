import { Suspense } from "react";
import { AppSkeleton } from "@/components/Skeleton";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { loadPairs } from "@/lib/pairs";
import { homeGeo } from "@/lib/home-geo";
import type { Geo } from "@/lib/types";
import NamesakeApp from "./NamesakeApp";

const ORIGINS = ["English", "Irish", "Scottish", "Welsh", "Cornish"];

async function AppPage({ searchParams }: PageProps<"/app">) {
  const sp = await searchParams;
  const { sb, user } = await currentUser();
  if (!user) redirect("/login?next=/app");

  const [{ data: profile }, pairs, { data: geos }] = await Promise.all([
    sb.from("profiles").select("display_name, avatar_url, voice, active_pair_id").eq("id", user.id).single(),
    loadPairs(sb, user.id),
    sb.from("geos").select("code, label, flag, sort, first_year, last_year").not("first_year", "is", null).order("sort"),
  ]);
  if (!pairs.length) redirect("/onboarding");

  const wanted = typeof sp.pair === "string" ? sp.pair : profile?.active_pair_id;
  const active = pairs.find((p) => p.id === wanted) ?? pairs[0];

  // Vercel adds where the visitor is to every request
  const at = await headers();
  const home = homeGeo(at.get("x-vercel-ip-country"), at.get("x-vercel-ip-country-region"), (geos ?? []) as Geo[]);

  return (
    <NamesakeApp
      key={active.id}
      me={{ id: user.id, name: profile?.display_name ?? user.email ?? "", avatar: profile?.avatar_url ?? null, voice: profile?.voice ?? "" }}
      pairs={pairs}
      activeId={active.id}
      geos={(geos ?? []) as Geo[]}
      home={home}
      origins={ORIGINS}
      justPaired={sp.matched === "1"}
    />
  );
}

export default function Page(props: PageProps<"/app">) {
  return (
    <Suspense fallback={<AppSkeleton />}>
      <AppPage {...props} />
    </Suspense>
  );
}
