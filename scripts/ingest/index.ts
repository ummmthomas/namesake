/*
 Loads the curated name list and official popularity statistics into Supabase.

   npm run ingest                          # curated names + every source with a public URL
   npm run ingest -- --only ew,ie          # just some geos
   npm run ingest -- --file sc=./scotland.csv --only sc
   npm run ingest -- --dry-run             # parse and report, write nothing
   npm run ingest -- --curated-only
   npm run ingest -- --geos-only           # refresh each country's label, flag and years, touch nothing else
   npm run ingest -- --short-forms-only    # re-judge which names shorten, touch nothing else

 Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in .env.local).
*/
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { SOURCES, titleCase } from "./sources";
import { mergeSame, type StatRow } from "./tabular";
import { loadShortForms } from "./shorten";

const args = process.argv.slice(2);
const flag = (k: string) => args.includes(`--${k}`);
const opt = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const FROM = Number(opt("from") ?? 1995);
const KEEP_TOP = Number(opt("top") ?? 1000); // ranks kept per geo / sex / year
const DRY = flag("dry-run");
const ONLY = opt("only")?.split(",");
const FILES = Object.fromEntries(
  args.flatMap((a, i) => (a === "--file" ? [args[i + 1].split("=")] : [])).map(([g, p]) => [g, path.resolve(p)])
);

function loadEnv() {
  return readFile(".env.local", "utf8")
    .then((t) => {
      for (const l of t.split("\n")) {
        const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
      }
    })
    .catch(() => {});
}

interface NameRow {
  id: string;
  name: string;
  gender: "f" | "m" | "u";
  origin: string | null;
  pron: string | null;
  meaning: string | null;
  say: string | null;
  curated: boolean;
  retired: boolean;
  best_rank: number | null;
  geos: string[];
}

const keyOf = (name: string) => name.normalize("NFC").trim().toLowerCase();

async function curated(): Promise<NameRow[]> {
  const txt = await readFile(path.join("data", "curated.txt"), "utf8");
  return txt
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => {
      const retired = l.startsWith("~");
      const [name, g, origin, pron, meaning, say] = l.replace(/^~/, "").split("|");
      return {
        id: keyOf(name), name, gender: g as NameRow["gender"], origin, pron, meaning, say: say || null,
        curated: true, retired, best_rank: null, geos: [],
      };
    });
}

/** Rank by count where a source gives counts only (standard competition ranking). */
function withRanks(rows: StatRow[]): StatRow[] {
  const groups = new Map<string, StatRow[]>();
  for (const r of rows) {
    const k = `${r.sex}|${r.year}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(r);
  }
  for (const g of groups.values()) {
    if (g.every((r) => r.rank !== undefined)) continue;
    g.sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
    let rank = 0, prev = -1;
    g.forEach((r, i) => {
      if (r.count !== prev) { rank = i + 1; prev = r.count ?? 0; }
      if (r.rank === undefined) r.rank = rank;
    });
  }
  return rows;
}

const cleanName = (raw: string) => {
  const n = raw.normalize("NFC").replace(/\s+/g, " ").replace(/[*†‡]+$/, "").trim();
  // some publishers shout: OLIVIA → Olivia
  return n.length > 1 && n === n.toUpperCase() ? titleCase(n) : n;
};

/** Updates `shortens` and `short_forms` on every name already in the database. */
async function shortFormsOnly(shorten: Awaited<ReturnType<typeof loadShortForms>>) {
  const db = connect();
  const rows: { id: string; name: string; gender: string; pron: string | null }[] = [];
  for (;;) {
    const { data } = await must(db.from("names").select("id, name, gender, pron").order("id").range(rows.length, rows.length + 999));
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) break;
  }
  const out = rows.map((r) => ({ id: r.id, name: r.name, gender: r.gender, ...shorten(r.name, r.pron) }));
  console.log(`${out.length} names: ${out.filter((r) => r.shortens).length} shorten (${out.filter((r) => r.short_forms).length} with known short forms)`);
  if (DRY) return console.log("dry run: nothing written");
  for (let i = 0; i < out.length; i += 2000) await must(db.from("names").upsert(out.slice(i, i + 2000)));
  console.log("done");
}

/**
 * Saves each country's label, flag and years. The years are read back from the stats in the
 * database, for every country, so loading one on its own can't blank the others.
 */
async function saveGeos(db: ReturnType<typeof connect>, loaded: string[] = []) {
  await must(db.from("geos").upsert(SOURCES.map((s) => s.geo)));
  await Promise.all(
    SOURCES.map(async ({ geo: { code } }) => {
      const edge = async (ascending: boolean) =>
        ((await must(db.from("name_stats").select("year").eq("geo", code).order("year", { ascending }).limit(1))).data?.[0]?.year as number | undefined) ?? null;
      const [first_year, last_year] = await Promise.all([edge(true), edge(false)]);
      await must(db.from("geos").update({ first_year, last_year, ...(loaded.includes(code) ? { updated_at: new Date().toISOString() } : {}) }).eq("code", code));
      console.log(`${code}: ${first_year ? `${first_year}–${last_year}` : "no data loaded"}`);
    })
  );
}

function connect() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  return createClient(url, key, { auth: { persistSession: false } });
}

async function main() {
  await loadEnv();
  const shorten = await loadShortForms();
  if (flag("short-forms-only")) return shortFormsOnly(shorten);
  if (flag("geos-only")) return saveGeos(connect());
  const names = new Map<string, NameRow>();
  for (const c of await curated()) names.set(c.id, c);
  console.log(`curated: ${names.size} names`);

  const stats: { name_id: string; geo: string; sex: "f" | "m"; year: number; rank: number | null; count: number | null }[] = [];
  const sexWeight = new Map<string, { f: number; m: number }>();
  const spellings = new Map<string, Map<string, number>>();
  const geosDone: { code: string; first: number; last: number }[] = [];

  const sources = flag("curated-only") ? [] : SOURCES.filter((s) => (!ONLY || ONLY.includes(s.geo.code)) && (!s.fileOnly || FILES[s.geo.code]));
  if (!flag("curated-only")) for (const s of SOURCES) if (s.fileOnly && !FILES[s.geo.code] && (!ONLY || ONLY.includes(s.geo.code)))
    console.log(`${s.geo.code}: skipped (no public URL; pass --file ${s.geo.code}=<downloaded file>)`);

  for (const src of sources) {
    const code = src.geo.code;
    try {
      const raw = (await src.load({ file: FILES[code], from: FROM }))
        .map((r) => ({ ...r, name: cleanName(r.name) }))
        .filter((r) => r.year >= FROM && r.count !== 0 && r.name && /\p{L}/u.test(r.name) && r.name.length <= 30);
      const rows = withRanks(mergeSame(raw)).filter((r) => (r.rank ?? Infinity) <= KEEP_TOP);
      if (!rows.length) throw new Error("parsed 0 rows — the file layout may have changed");
      const years = rows.map((r) => r.year);
      const first = years.reduce((a, b) => Math.min(a, b)), last = years.reduce((a, b) => Math.max(a, b));
      console.log(`${code}: ${rows.length.toLocaleString()} rows, ${new Set(rows.map((r) => keyOf(r.name))).size.toLocaleString()} names, ${first}–${last}`);
      geosDone.push({ code, first, last });
      for (const r of rows) {
        const id = keyOf(r.name);
        const w = sexWeight.get(id) ?? { f: 0, m: 0 };
        w[r.sex] += r.count ?? 1000 / (r.rank ?? 1000);
        sexWeight.set(id, w);
        const sp = spellings.get(id) ?? new Map();
        sp.set(r.name, (sp.get(r.name) ?? 0) + 1);
        spellings.set(id, sp);
        stats.push({ name_id: id, geo: code, sex: r.sex, year: r.year, rank: r.rank ?? null, count: r.count ?? null });
      }
    } catch (e) {
      console.error(`${code}: FAILED — ${(e as Error).message}`);
    }
  }

  // build / enrich name rows
  for (const [id, w] of sexWeight) {
    const total = w.f + w.m;
    const minority = Math.min(w.f, w.m) / total;
    const gender = minority >= 0.2 ? "u" : w.f > w.m ? "f" : "m";
    const existing = names.get(id);
    if (existing) continue; // curated gender wins
    const spelling = [...spellings.get(id)!.entries()].sort((a, b) => b[1] - a[1])[0][0];
    names.set(id, { id, name: spelling, gender, origin: null, pron: null, meaning: null, say: null, curated: false, retired: false, best_rank: null, geos: [] });
  }
  for (const s of stats) {
    const n = names.get(s.name_id)!;
    if (s.rank != null) n.best_rank = Math.min(n.best_rank ?? Infinity, s.rank);
    if (!n.geos.includes(s.geo)) n.geos.push(s.geo);
  }

  console.log(`total: ${names.size.toLocaleString()} names, ${stats.length.toLocaleString()} stat rows`);
  if (DRY) {
    const all = [...names.values()];
    const by = (g: string) => all.filter((n) => n.gender === g);
    const top = (g: string) => by(g).filter((n) => n.best_rank != null).sort((a, b) => a.best_rank! - b.best_rank!).slice(0, 12).map((n) => n.name).join(", ");
    console.log(`girls ${by("f").length}, boys ${by("m").length}, unisex ${by("u").length}`);
    console.log(`most popular unisex: ${top("u")}`);
    return console.log("dry run: nothing written");
  }

  const db = connect();

  // name_stats rows point at a geo, so any new one has to exist first
  await must(db.from("geos").upsert(SOURCES.map((s) => s.geo)));

  // best_rank / geos are recomputed in SQL from every geo's stats, so a partial run can't clobber them
  const nameRows = [...names.values()].map(({ id, name, gender, origin, pron, meaning, say, curated, retired }) => ({ id, name, gender, origin, pron, meaning, say, curated, retired, ...shorten(name, pron) }));
  for (let i = 0; i < nameRows.length; i += 2000) {
    await must(db.from("names").upsert(nameRows.slice(i, i + 2000)));
    process.stdout.write(`\rnames ${Math.min(i + 2000, nameRows.length)}/${nameRows.length}`);
  }
  console.log();

  for (const g of geosDone) {
    await must(db.from("name_stats").delete().eq("geo", g.code));
    const rows = stats.filter((s) => s.geo === g.code);
    for (let i = 0; i < rows.length; i += 5000) {
      await must(db.from("name_stats").upsert(rows.slice(i, i + 5000)));
      process.stdout.write(`\r${g.code} stats ${Math.min(i + 5000, rows.length)}/${rows.length}`);
    }
    console.log();
  }
  // Straight after a big load this can run past the database's time limit. It's all or nothing, so asking again is safe.
  for (let tries = 1; ; tries++) {
    const { error } = await db.rpc("refresh_name_summary");
    if (!error) break;
    if (tries === 5 || !/timeout/i.test(error.message)) throw new Error(error.message);
    await new Promise((r) => setTimeout(r, 10_000));
  }
  await saveGeos(db, geosDone.map((g) => g.code));
  console.log("done");
}

async function must<T extends { error: { message: string } | null }>(p: PromiseLike<T>) {
  const r = await p;
  if (r.error) throw new Error(r.error.message);
  return r;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
