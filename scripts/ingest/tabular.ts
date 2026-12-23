// Turns a sheet of cells (from CSV or XLSX) into name-stat records, whatever its layout:
//  - long:  one row per name/year, columns like Year | Sex | Name | Count | Rank
//  - wide:  one row per name, a column per year (counts or ranks), e.g. Name | 1996 | 1997 …
//  - paired wide: header cells like "2023 Rank" / "2023 Count", or a year row above a Rank/Count row
// Each parser is forgiving because these files change shape between editions.

export type Sex = "f" | "m";
export interface StatRow {
  name: string;
  sex: Sex;
  year: number;
  count?: number;
  rank?: number;
}
export type Cell = string | number | null | undefined;

export interface Context {
  sex?: Sex;         // when the file or sheet is for one sex only
  year?: number;     // when the file is for one year only
}

const YEAR = /^(19|20)\d{2}$/;
const NAME_HEAD = /(^|[\s/])(first ?|given |baby )?names?\b|^nom\b|pr[ée]nom|preusuel/i;
const NOT_NAME = /count|number|rank|freq|total|occurrences/i;
const isNameHead = (c: string) => c.length < 30 && NAME_HEAD.test(c) && !NOT_NAME.test(c);
const yearOf = (v: Cell) => {
  const m = String(v ?? "").match(/\b(19\d{2}|20\d{2})\b/);
  return m ? Number(m[1]) : undefined;
};
const num = (v: Cell) => {
  if (typeof v === "number") return v;
  const s = String(v ?? "").replace(/[,\s]/g, "").replace(/^[=:]+$/, "");
  if (!s || !/^\d+(\.\d+)?$/.test(s)) return undefined;
  return Number(s);
};
const txt = (v: Cell) => String(v ?? "").trim();

export function sexFrom(v: Cell): Sex | undefined {
  const s = txt(v).toLowerCase();
  if (/^(f|g|female|girls?|femme|féminin|feminin|2|fille|filles|w|women)$/.test(s)) return "f";
  if (/^(m|b|male|boys?|homme|masculin|1|garçon|garcon|garçons)$/.test(s)) return "m";
  if (/girl|female|fém|femin|fille/.test(s)) return "f";
  if (/boy|\bmale|mascul|garç|garc/.test(s)) return "m";
  return undefined;
}

export function parseTable(rows: Cell[][], ctx: Context = {}): StatRow[] {
  rows = rows.filter((r) => r && r.some((c) => txt(c) !== ""));
  if (rows.length < 2) return [];

  // find the header row: the first row (within 30) that has a "name" column
  let h = -1;
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    if (rows[i].some((c) => isNameHead(txt(c)))) {
      h = i;
      break;
    }
  }
  if (h < 0) return [];
  const head = rows[h].map(txt);
  const above = h > 0 ? rows[h - 1].map(txt) : [];
  // carry merged year cells rightwards in the row above the header
  let carry = "";
  const aboveFilled = head.map((_, i) => {
    const v = above[i] ?? "";
    if (v) carry = v;
    return yearOf(v) ? carry : yearOf(carry) && !v ? carry : v;
  });

  const nameCols = head.map((c, i) => (isNameHead(c) ? i : -1)).filter((i) => i >= 0);
  const yearCol = head.findIndex((c) => /^(year|ann[ée]e|annais|yr)\b/i.test(c));
  const sexCol = head.findIndex((c) => /^(sex|gender|sexe|genre)\b/i.test(c));
  const countCol = head.findIndex((c) => /count|number|frequency|fr[ée]quence|occurrences|nombre|total|births|^n$|^no\.?$/i.test(c) && !YEAR.test(c));
  const rankCol = head.findIndex((c) => /^(rank|rang|position)\b/i.test(c));

  // columns that carry a year in the header (wide layouts)
  const yearCols: { i: number; year: number; kind: "rank" | "count" | "unknown"; sex?: Sex }[] = [];
  head.forEach((c, i) => {
    const y = yearOf(c) ?? (/(rank|count|number)/i.test(c) ? yearOf(aboveFilled[i]) : undefined);
    if (!y || i === yearCol) return;
    const label = `${c} ${aboveFilled[i] ?? ""}`;
    const kind = /rank/i.test(label) ? "rank" : /count|number|freq|births/i.test(label) ? "count" : "unknown";
    yearCols.push({ i, year: y, kind, sex: sexFrom(label.match(/boys?|girls?|male|female/i)?.[0]) });
  });

  const out: StatRow[] = [];
  const body = rows.slice(h + 1);

  if (yearCols.length >= 2) {
    // Wide. When several name columns exist (boys and girls side by side), pair each
    // year column with the nearest name column to its left.
    for (const r of body) {
      for (const yc of yearCols) {
        const ni = nameCols.filter((n) => n < yc.i).pop() ?? nameCols[0];
        const name = txt(r[ni]);
        if (!name || /^total/i.test(name)) continue;
        const v = num(r[yc.i]);
        if (v === undefined) continue;
        const sex = yc.sex ?? ctx.sex ?? (sexCol >= 0 ? sexFrom(r[sexCol]) : undefined) ?? sexFrom(head[ni]);
        if (!sex) continue;
        const rec: StatRow = { name, sex, year: yc.year };
        if (yc.kind === "rank") rec.rank = v;
        else rec.count = v;
        out.push(rec);
      }
    }
    return mergeSame(out);
  }

  // Long layout
  for (const r of body) {
    for (const ni of nameCols) {
      const name = txt(r[ni]);
      if (!name || /^total/i.test(name)) continue;
      const year = yearCol >= 0 ? num(r[yearCol]) : ctx.year;
      if (!year) continue;
      const sex = (sexCol >= 0 ? sexFrom(r[sexCol]) : undefined) ?? sexFrom(head[ni]) ?? ctx.sex;
      if (!sex) continue;
      const rec: StatRow = { name, sex, year };
      // with two name columns, the count/rank to use is the one right after each name
      const c = nameCols.length > 1 ? num(r[ni + 1]) : countCol >= 0 ? num(r[countCol]) : undefined;
      const k = rankCol >= 0 && nameCols.length === 1 ? num(r[rankCol]) : undefined;
      if (c !== undefined) rec.count = c;
      if (k !== undefined) rec.rank = k;
      if (rec.count === undefined && rec.rank === undefined) continue;
      out.push(rec);
    }
  }
  return mergeSame(out);
}

/** One row per name, sex and year: some files list a name twice ("Lise" and "lise"). */
export function mergeSame(rows: StatRow[]): StatRow[] {
  const m = new Map<string, StatRow>();
  for (const r of rows) {
    const k = `${r.name.toLowerCase()}|${r.sex}|${r.year}`;
    const prev = m.get(k);
    if (!prev) m.set(k, { ...r });
    else {
      if (r.count !== undefined) prev.count = (prev.count ?? 0) + r.count;
      if (r.rank !== undefined) prev.rank = Math.min(prev.rank ?? Infinity, r.rank);
    }
  }
  return [...m.values()];
}

// Minimal RFC 4180 CSV parser; detects ; or , or tab.
export function parseCSV(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const first = text.slice(0, text.indexOf("\n") >>> 0 || 2000);
  const delim = [";", "\t", ","].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows;
}
