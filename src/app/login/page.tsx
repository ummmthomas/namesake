import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { NurseryLoading, skyViewport } from "@/components/Nursery";
import LoginScreen from "./LoginScreen";

export const viewport = skyViewport;

async function Login({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  const error = typeof sp.error === "string" ? sp.error : "";
  const { user } = await currentUser();
  if (user) redirect(next);
  return <LoginScreen next={next} error={error} />;
}

export default function Page(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<NurseryLoading />}>
      <Login {...props} />
    </Suspense>
  );
}
