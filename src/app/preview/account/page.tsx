import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AppSkeleton } from "@/components/Skeleton";
import { collection } from "./names";
import TestAccount from "./TestAccount";

async function Account() {
  return <TestAccount names={await collection()} />;
}

/** A working account with a pretend partner, for trying the whole app without signing in. 404s once deployed. */
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense fallback={<AppSkeleton />}>
      <Account />
    </Suspense>
  );
}
