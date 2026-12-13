import { Suspense } from "react";
import Loading from "@/components/Loading";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import GoogleButton from "@/components/GoogleButton";

async function Home() {
  const { user } = await currentUser();
  if (user) redirect("/app");
  return (
    <div className="page">
      <div className="brand">Name<span>sake</span></div>
      <div className="hero">
        <h1>
          Find the name you <em>both</em> love.
        </h1>
        <p>
          Swipe through thousands of baby names, from Saoirse to Seren, with the popularity of each one over the last
          30 years across the UK, Ireland, the US, Canada, Australia and France. When you and your partner both swipe
          right, it&apos;s a match.
        </p>
        <GoogleButton />
        <p className="tip">You&apos;ll sign in with Google, then invite your partner or accept their invite.</p>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  );
}
