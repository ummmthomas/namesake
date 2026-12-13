import type { SupabaseClient } from "@supabase/supabase-js";
import type { PairView, Person } from "./types";

interface Row {
  pair_id: string;
  joined_at: string;
  pairs: {
    id: string;
    name: string | null;
    pair_members: { user_id: string; profiles: Person | null }[];
    invites: { token: string; invitee_name: string | null; invitee_email: string | null; accepted_at: string | null; expires_at: string }[];
  } | null;
}

/** Every pair the user belongs to, with the partner (if joined) and any open invite. */
export async function loadPairs(sb: SupabaseClient, userId: string): Promise<PairView[]> {
  const { data, error } = await sb
    .from("pair_members")
    .select(
      "pair_id, joined_at, pairs(id, name, pair_members(user_id, profiles(id, display_name, avatar_url)), invites(token, invitee_name, invitee_email, accepted_at, expires_at))"
    )
    .eq("user_id", userId)
    .order("joined_at");
  if (error) throw error;
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.pairs)
    .map((r) => {
      const p = r.pairs!;
      const partner = p.pair_members.find((m) => m.user_id !== userId)?.profiles ?? null;
      const inv = p.invites.find((i) => !i.accepted_at && new Date(i.expires_at) > new Date()) ?? null;
      return {
        id: p.id,
        name: p.name,
        partner,
        invite: partner || !inv ? null : { token: inv.token, invitee_name: inv.invitee_name, invitee_email: inv.invitee_email },
      };
    });
}
