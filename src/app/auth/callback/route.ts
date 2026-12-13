import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

// Google sends people back here after sign-in. Exchanges the code for a session and,
// when the contacts scope was granted, keeps Google's access token in a short-lived
// httpOnly cookie so /api/contacts can read the person's contacts (it never reaches the page).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));
  if (!code) return NextResponse.redirect(`${origin}/login?error=missing_code`);

  const sb = await supabaseServer();
  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  if (error || !data.session) return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error?.message ?? "sign_in_failed")}`);

  // first visit: send to onboarding unless they're on their way to accept an invite
  let dest = next;
  if (!next.startsWith("/invite/") && !next.startsWith("/onboarding")) {
    const { data: profile } = await sb.from("profiles").select("onboarded_at").eq("id", data.user.id).single();
    const { count } = await sb.from("pair_members").select("pair_id", { count: "exact", head: true }).eq("user_id", data.user.id);
    if (!profile?.onboarded_at && !count) dest = "/onboarding";
  }

  const res = NextResponse.redirect(`${origin}${dest}`);
  const token = data.session.provider_token;
  if (token && searchParams.get("contacts") === "1") {
    res.cookies.set("g_contacts", token, { httpOnly: true, secure: origin.startsWith("https"), sameSite: "lax", path: "/api/contacts", maxAge: 50 * 60 });
  }
  return res;
}
