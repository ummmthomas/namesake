import { notFound } from "next/navigation";
import { skyViewport } from "@/components/Nursery";
import Preview from "./Preview";

export const viewport = skyViewport;

/** Every signed-out and onboarding screen with sample data, for local design work. 404s once deployed. */
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Preview />;
}
