import { notFound } from "next/navigation";
import Preview from "./Preview";

/** Every screen with sample data, signed in or out, for local design work. 404s once deployed. */
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Preview />;
}
