import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { localName } from "@/lib/local-names";
import { NurseryLoading, skyViewport } from "@/components/Nursery";
import HomeScreen from "./HomeScreen";

export const viewport = skyViewport;

async function Home() {
  const { user } = await currentUser();
  if (user) redirect("/app");
  // Vercel adds the visitor's country to every request
  const local = localName((await headers()).get("x-vercel-ip-country"));
  return <HomeScreen local={local} />;
}

export default function Page() {
  return (
    <Suspense fallback={<NurseryLoading />}>
      <Home />
    </Suspense>
  );
}
