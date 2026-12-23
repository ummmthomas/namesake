import { Suspense } from "react";
import Loading from "@/components/Loading";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import GoogleButton from "@/components/GoogleButton";
import Brand from "@/components/Brand";

async function Login({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  const error = typeof sp.error === "string" ? sp.error : "";
  const { user } = await currentUser();
  if (user) redirect(next);
  return (
    <div className="page">
      <Brand href="/" />
      <div className="hero">
        <h1>Sign in</h1>
        <p>Your swipes, matches and ratings are saved to your account, so they follow you to any device.</p>
        {error && <p className="err">Sign-in didn&apos;t finish: {error}</p>}
      </div>
      <div className="bottomcta">
        <GoogleButton next={next} />
      </div>
    </div>
  );
}

export default function Page(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<Loading />}>
      <Login {...props} />
    </Suspense>
  );
}
