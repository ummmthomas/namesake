import "server-only";
import type { User } from "@supabase/supabase-js";

/**
 * Whether this is the person who runs the app: the Google account named in OWNER_EMAIL.
 * Checks the address Google vouched for, not the profile's, which a member could have typed. With OWNER_EMAIL
 * unset, nobody is. Pass a user from `currentUser()`, which has been verified with Supabase Auth.
 */
export function isOwner(user: User | null) {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!owner || !user) return false;
  return !!user.identities?.some((i) => {
    const { email, email_verified } = i.identity_data ?? {};
    return i.provider === "google" && email_verified === true && typeof email === "string" && email.toLowerCase() === owner;
  });
}
