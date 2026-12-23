import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { NurseryLoading, skyViewport } from "@/components/Nursery";
import HomeScreen from "./HomeScreen";

export const viewport = skyViewport;

async function Home() {
  const { user } = await currentUser();
  if (user) redirect("/app");
  return <HomeScreen />;
}

export default function Page() {
  return (
    <Suspense fallback={<NurseryLoading />}>
      <Home />
    </Suspense>
  );
}
