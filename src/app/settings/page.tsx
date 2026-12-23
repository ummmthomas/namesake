import { Suspense } from "react";
import { SettingsSkeleton } from "@/components/Skeleton";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { loadPairs } from "@/lib/pairs";
import Settings from "./Settings";

async function SettingsPage() {
  const { sb, user } = await currentUser();
  if (!user) redirect("/login?next=/settings");
  const [{ data: profile }, pairs] = await Promise.all([
    sb.from("profiles").select("display_name, avatar_url, email, voice").eq("id", user.id).single(),
    loadPairs(sb, user.id),
  ]);
  // how many swipes / likes each pair has, for the danger-zone labels
  const stats: Record<string, { swipes: number; likes: number; ratings: number }> = {};
  await Promise.all(
    pairs.map(async (p) => {
      const base = () => sb.from("swipes").select("name_id", { count: "exact", head: true }).eq("pair_id", p.id).eq("user_id", user.id);
      const [all, liked, rated] = await Promise.all([
        base(),
        base().eq("liked", true),
        sb.from("ratings").select("name_id", { count: "exact", head: true }).eq("pair_id", p.id).eq("user_id", user.id),
      ]);
      stats[p.id] = { swipes: all.count ?? 0, likes: liked.count ?? 0, ratings: rated.count ?? 0 };
    })
  );
  return (
    <Settings
      me={{ id: user.id, name: profile?.display_name ?? "", email: profile?.email ?? user.email ?? "", avatar: profile?.avatar_url ?? null, voice: profile?.voice ?? "" }}
      pairs={pairs}
      stats={stats}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsPage />
    </Suspense>
  );
}
