import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/supabase/server";
import { lookupName, type Draft } from "@/lib/lookup";
import type { NameCard, Popularity } from "@/lib/types";

export interface Lookup {
  name: string;
  /** Our own entry for the name, with its popularity, if we have one. */
  known: NameCard | null;
  draft: Draft;
}

// What we can find out about a name someone wants to recommend.
export async function GET(request: NextRequest) {
  const { sb, user } = await currentUser();
  if (!user) return NextResponse.json({ error: "signed_out" }, { status: 401 });
  const raw = (request.nextUrl.searchParams.get("name") ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!/^\p{L}[\p{L}\p{M}' ’.-]{0,29}$/u.test(raw)) return NextResponse.json({ error: "bad_name" }, { status: 400 });
  // "saoirse" → "Saoirse", but leave "McKenna" alone
  const typed = raw === raw.toLowerCase() || raw === raw.toUpperCase() ? raw.toLowerCase().replace(/(^|[\s'’-])\p{L}/gu, (c) => c.toUpperCase()) : raw;

  const id = raw.toLowerCase();
  const [{ data: row }, { data: pop }] = await Promise.all([
    sb.from("names").select("id, name, gender, origin, pron, meaning, say, curated, best_rank, geos, short_forms").eq("id", id).eq("bespoke", false).maybeSingle(),
    sb.rpc("name_popularity", { p_ids: [id] }),
  ]);
  const known = row ? ({ ...row, popularity: (pop ?? []) as Popularity[] } as NameCard) : null;
  const name = known?.name ?? typed;
  const complete = known?.origin && known.pron && known.meaning;
  const found = complete ? null : await lookupName(name);
  const draft: Draft = {
    gender: known?.gender ?? found?.gender ?? null,
    origin: known?.origin ?? found?.origin ?? null,
    pron: known?.pron ?? found?.pron ?? null,
    meaning: known?.meaning ?? found?.meaning ?? null,
    sources: found?.sources ?? [],
    failed: found?.failed ?? false,
  };
  return NextResponse.json({ name, known, draft } satisfies Lookup);
}
