import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/supabase/server";

export interface Contact {
  name: string;
  email: string;
  photo?: string;
}

interface Person {
  names?: { displayName?: string }[];
  emailAddresses?: { value?: string }[];
  photos?: { url?: string; default?: boolean }[];
}

// Lists the signed-in person's Google contacts (saved + "other contacts") that have an email.
export async function GET(request: NextRequest) {
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "signed_out" }, { status: 401 });
  const token = request.cookies.get("g_contacts")?.value;
  if (!token) return NextResponse.json({ error: "needs_consent" }, { status: 403 });

  const headers = { authorization: `Bearer ${token}` };
  const people: Person[] = [];
  const pull = async (url: string, key: "connections" | "otherContacts") => {
    let pageToken = "";
    for (let i = 0; i < 10; i++) {
      const res = await fetch(`${url}${pageToken ? `&pageToken=${pageToken}` : ""}`, { headers, cache: "no-store" });
      if (res.status === 401 || res.status === 403) return res.status;
      if (!res.ok) return res.status;
      const j = (await res.json()) as { [k: string]: Person[] | string | undefined; nextPageToken?: string };
      people.push(...((j[key] as Person[]) ?? []));
      if (!j.nextPageToken) break;
      pageToken = j.nextPageToken;
    }
    return 200;
  };
  const a = await pull("https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,photos&pageSize=1000&sortOrder=LAST_MODIFIED_DESCENDING", "connections");
  if (a === 401) {
    const res = NextResponse.json({ error: "needs_consent" }, { status: 403 });
    res.cookies.delete({ name: "g_contacts", path: "/api/contacts" });
    return res;
  }
  await pull("https://people.googleapis.com/v1/otherContacts?readMask=names,emailAddresses,photos&pageSize=1000", "otherContacts");

  const seen = new Set<string>();
  const contacts: Contact[] = [];
  for (const p of people) {
    for (const e of p.emailAddresses ?? []) {
      const email = e.value?.trim().toLowerCase();
      if (!email || seen.has(email) || email === user.email?.toLowerCase()) continue;
      seen.add(email);
      const photo = p.photos?.find((x) => !x.default)?.url;
      contacts.push({ name: p.names?.[0]?.displayName ?? email.split("@")[0], email, photo });
    }
  }
  contacts.sort((x, y) => x.name.localeCompare(y.name));
  return NextResponse.json({ contacts });
}
