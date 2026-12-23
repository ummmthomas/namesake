import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { NurseryLoading } from "@/components/Nursery";
import { isOwner } from "@/lib/owner";
import { SUPABASE_URL } from "@/lib/supabase/env";
import { currentUser } from "@/lib/supabase/server";
import { rangeOf, type UsageReport } from "@/lib/usage";
import Dashboard, { DashboardProblem } from "./Dashboard";

export const metadata: Metadata = { title: "Analytics — Namesake", robots: { index: false, follow: false } };

async function Analytics({ searchParams }: PageProps<"/analytics">) {
  const { user } = await currentUser();
  if (!user) redirect("/login?next=/analytics");
  if (!isOwner(user)) notFound(); // to everyone else, there's no such page

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return <DashboardProblem>Set SUPABASE_SERVICE_ROLE_KEY on this server, then reload.</DashboardProblem>;

  const range = rangeOf((await searchParams).days);
  const admin = createClient(SUPABASE_URL, key, { auth: { persistSession: false } });
  const { data, error } = await admin.rpc("usage_report", { p_days: range.days });
  if (error?.code === "PGRST202" || (data && !(data as Partial<UsageReport>).accounts))
    return <DashboardProblem>Run supabase/migrations/20261223000005_usage_funnels.sql in the Supabase SQL editor, then reload.</DashboardProblem>;
  if (error) return <DashboardProblem>The database said: {error.message}</DashboardProblem>;
  return <Dashboard report={data as UsageReport} range={range.key} />;
}

export default function Page(props: PageProps<"/analytics">) {
  return (
    <Suspense fallback={<NurseryLoading />}>
      <Analytics {...props} />
    </Suspense>
  );
}
