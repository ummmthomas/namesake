"use client";
import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_KEY } from "./env";

let client: ReturnType<typeof createBrowserClient> | undefined;
export function supabaseBrowser() {
  return (client ??= createBrowserClient(SUPABASE_URL, SUPABASE_KEY));
}
