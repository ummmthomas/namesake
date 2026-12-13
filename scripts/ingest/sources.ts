// One adapter per official baby-name dataset. Each returns raw StatRows for its geo.
// URLs that embed an edition year are kept here in one place: bump them when a new
// edition is published, or pass `--file <geo>=<path>` to use a file you downloaded.

import { unzipSync, strFromU8 } from "fflate";
import ExcelJS from "exceljs";
import { parseCSV, parseTable, sexFrom, type Cell, type Sex, type StatRow } from "./tabular";
import { getBytes, getJSON } from "./fetch";

export interface Geo {
  code: string;
  label: string;
  flag: string;
  sort: number;
  source: string;
  source_url: string;
}

export interface Source {
  geo: Geo;
  /** a source is "file only" when there's no stable public URL: it runs only with --file */
  fileOnly?: boolean;
  load(opts: { file?: string; from: number }): Promise<StatRow[]>;
}

// ---------------------------------------------------------------- helpers
async function xlsxRows(buf: Uint8Array): Promise<{ sheet: string; rows: Cell[][] }[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb.worksheets.map((ws) => {
    const rows: Cell[][] = [];
    ws.eachRow({ includeEmpty: false }, (r) => {
      const vals = (r.values as unknown[]).slice(1).map((v) => {
        if (v && typeof v === "object") {
          const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] };
          if (o.richText) return o.richText.map((t) => t.text).join("");
          return (o.result ?? o.text ?? null) as Cell;
        }
        return v as Cell;
      });
      rows.push(vals);
    });
    return { sheet: ws.name, rows };
  });
}

async function tableFile(buf: Uint8Array, nameHint: string, ctx: { sex?: Sex; year?: number } = {}): Promise<StatRow[]> {
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    // zip: either an xlsx or an archive of CSVs
    const files = unzipSync(buf);
    if (files["[Content_Types].xml"]) {
      const sheets = await xlsxRows(buf);
      return sheets.flatMap(({ sheet, rows }) => {
        if (/content|note|metadata|cover|info|table of|definitions/i.test(sheet)) return [];
        // sex from the sheet name, else from its title rows ("Names for baby girls …")
        const title = rows.slice(0, 4).map((r) => r.join(" ")).join(" ");
        const sex = sexFrom(sheet.match(/boys?|girls?|male|female/i)?.[0]) ?? sexFrom(title.match(/\b(boys?|girls?|male|female)\b/i)?.[0]) ?? ctx.sex;
        return parseTable(rows, { ...ctx, sex });
      });
    }
    return Object.entries(files).flatMap(([n, b]) =>
      /\.(csv|txt)$/i.test(n) ? parseTable(parseCSV(strFromU8(b, true)), ctx) : []
    );
  }
  return parseTable(parseCSV(new TextDecoder(/latin|iso/i.test(nameHint) ? "latin1" : "utf-8").decode(buf)), ctx);
}

// ---------------------------------------------------------------- adapters
export const SOURCES: Source[] = [
  {
    geo: {
      code: "ew", label: "England & Wales", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", sort: 1,
      source: "Office for National Statistics — Baby names in England and Wales: from 1996",
      source_url: "https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/livebirths/datasets/babynamesinenglandandwalesfrom1996",
    },
    async load({ file }) {
      const url = "https://www.ons.gov.uk/file?uri=/peoplepopulationandcommunity/birthsdeathsandmarriages/livebirths/datasets/babynamesinenglandandwalesfrom1996/1996to2025/babynames1996to2025.xlsx";
      return tableFile(await getBytes(file ?? url), "ons.xlsx");
    },
  },
  {
    geo: {
      code: "sc", label: "Scotland", flag: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", sort: 2,
      source: "National Records of Scotland — Babies' first names, full lists",
      source_url: "https://www.nrscotland.gov.uk/",
    },
    fileOnly: true,
    async load({ file }) {
      return tableFile(await getBytes(file!), file!);
    },
  },
  {
    geo: {
      code: "ni", label: "Northern Ireland", flag: "🇬🇧", sort: 3,
      source: "NISRA — Baby names, full lists",
      source_url: "https://www.nisra.gov.uk/",
    },
    fileOnly: true,
    async load({ file }) {
      return tableFile(await getBytes(file!), file!);
    },
  },
  {
    geo: {
      code: "ie", label: "Ireland", flag: "🇮🇪", sort: 4,
      source: "Central Statistics Office — VSA50 boys' and VSA60 girls' names (PxStat API)",
      source_url: "https://data.cso.ie/table/VSA50",
    },
    async load() {
      const out: StatRow[] = [];
      for (const [table, sex] of [["VSA50", "m"], ["VSA60", "f"]] as const) {
        const js = await getJSON(`https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/${table}/JSON-stat/2.0/en`);
        out.push(...fromJsonStat(js, sex));
      }
      return out;
    },
  },
  {
    geo: {
      code: "us", label: "United States", flag: "🇺🇸", sort: 10,
      source: "Social Security Administration — national baby names (names.zip)",
      source_url: "https://www.ssa.gov/oact/babynames/limits.html",
    },
    async load({ file, from }) {
      const zip = unzipSync(await getBytes(file ?? "https://www.ssa.gov/oact/babynames/names.zip"));
      const out: StatRow[] = [];
      for (const [fname, bytes] of Object.entries(zip)) {
        const y = Number(fname.match(/yob(\d{4})\.txt$/)?.[1]);
        if (!y || y < from) continue;
        for (const line of strFromU8(bytes).split(/\r?\n/)) {
          const [name, s, c] = line.split(",");
          if (name && c) out.push({ name, sex: s === "F" ? "f" : "m", year: y, count: Number(c) });
        }
      }
      return out;
    },
  },
  {
    geo: {
      code: "fr", label: "France", flag: "🇫🇷", sort: 20,
      source: "INSEE — Fichier des prénoms (national file)",
      source_url: "https://www.insee.fr/fr/statistiques/2540004",
    },
    async load({ file, from }) {
      const zip = unzipSync(await getBytes(file ?? "https://www.insee.fr/fr/statistiques/fichier/2540004/nat2021_csv.zip"));
      const out: StatRow[] = [];
      for (const [fname, bytes] of Object.entries(zip)) {
        if (!/\.csv$/i.test(fname)) continue;
        const rows = parseCSV(strFromU8(bytes));
        const head = rows[0].map((h) => h.toLowerCase().trim());
        const iS = head.indexOf("sexe"), iN = head.findIndex((h) => /preusuel|prenom|prénom/.test(h));
        const iY = head.findIndex((h) => /annais|periode|annee|année/.test(h)), iC = head.findIndex((h) => /nombre|valeur/.test(h));
        for (const r of rows.slice(1)) {
          const y = Number(r[iY]);
          const name = r[iN];
          if (!y || y < from || !name || name.startsWith("_")) continue;
          out.push({ name: titleCase(name), sex: r[iS] === "2" ? "f" : "m", year: y, count: Number(r[iC]) });
        }
      }
      return out;
    },
  },
  {
    geo: {
      code: "ca-on", label: "Ontario", flag: "🇨🇦", sort: 30,
      source: "Government of Ontario — Ontario top baby names (male / female)",
      source_url: "https://data.ontario.ca/dataset/ontario-top-baby-names-female",
    },
    async load({ file }) {
      if (file) return tableFile(await getBytes(file), file);
      const f = await getBytes("https://data.ontario.ca/dataset/4d339626-98f9-49fe-aede-d64f03fa914f/resource/acc72e92-3100-4a04-8f5f-4fad9cd77cc5/download/baby_names_-_female_.csv");
      const m = await getBytes("https://data.ontario.ca/dataset/eb4c585c-6ada-4de7-8ff1-e876fb1a6b0b/resource/5d8b8ece-fa01-43c5-955b-4b642b28c559/download/baby_names_-_male.csv");
      return [...(await tableFile(f, "on.csv", { sex: "f" })), ...(await tableFile(m, "on.csv", { sex: "m" }))];
    },
  },
  {
    geo: {
      code: "ca-bc", label: "British Columbia", flag: "🇨🇦", sort: 31,
      source: "BC Vital Statistics — most popular names for the past 100 years",
      source_url: "https://catalogue.data.gov.bc.ca/",
    },
    async load({ file }) {
      if (file) return tableFile(await getBytes(file), file);
      const f = await getBytes("https://www2.gov.bc.ca/assets/download/3DF4D54C10364F7F979B182E624C10E5");
      const m = await getBytes("https://www2.gov.bc.ca/assets/gov/birth-adoption-death-marriage-and-divorce/statistics-reports/bc-popular-boys-names.csv");
      return [...(await tableFile(f, "bc.csv", { sex: "f" })), ...(await tableFile(m, "bc.csv", { sex: "m" }))];
    },
  },
  {
    geo: {
      code: "au-nsw", label: "New South Wales", flag: "🇦🇺", sort: 40,
      source: "NSW Registry of Births, Deaths & Marriages — Popular baby names 1952 onwards",
      source_url: "https://data.nsw.gov.au/data/dataset/popular-baby-names-from-1952",
    },
    async load({ file }) {
      const url = "https://data.nsw.gov.au/data/dataset/a677cbe2-91e1-4e45-b771-08830d3d9e41/resource/2adcb228-9101-4c95-a786-b3216539b4a2/download/popular_baby_names_1952_to_2025.csv";
      return tableFile(await getBytes(file ?? url), "nsw.csv");
    },
  },
  {
    geo: {
      code: "au-qld", label: "Queensland", flag: "🇦🇺", sort: 41,
      source: "Queensland Government — Top 100 baby names (one file per year)",
      source_url: "https://www.data.qld.gov.au/dataset/2785b0e3-7926-4f23-bd13-7c81b232b744",
    },
    async load({ file, from }) {
      if (file) return tableFile(await getBytes(file), file);
      const pkg = (await getJSON("https://www.data.qld.gov.au/api/3/action/package_show?id=2785b0e3-7926-4f23-bd13-7c81b232b744")) as {
        result: { resources: { url: string; name?: string; format?: string }[] };
      };
      const out: StatRow[] = [];
      for (const r of pkg.result.resources) {
        if (!/csv/i.test(r.format ?? r.url)) continue;
        // Take the year from the resource's name ("2018 Top 100 Baby Names"), not the URL: older
        // URLs start with a publish date (20190129_…-2018.csv) that would be misread as the year.
        const yearIn = (s?: string) => s?.match(/\b(19|20)\d{2}\b/g)?.map(Number);
        const years = yearIn(r.name) ?? yearIn(r.url) ?? [];
        const year = years.length ? Math.max(...years) : undefined;
        // the multi-year back-catalogue file has a year column of its own
        if (year && year < from && !/to|-\s*20/i.test(r.name ?? "")) continue;
        const ranged = /(19|20)\d{2}\s*(to|-)\s*(19|20)\d{2}/i.test(`${r.name} ${r.url}`);
        out.push(...(await tableFile(await getBytes(r.url), r.url, ranged ? {} : { year })));
      }
      return out;
    },
  },
];

// ---------------------------------------------------------------- JSON-stat (CSO PxStat)
interface JsonStat {
  id: string[];
  size: number[];
  role?: { time?: string[]; metric?: string[] };
  dimension: Record<string, { label?: string; category: { index: Record<string, number> | string[]; label?: Record<string, string> } }>;
  value: (number | null)[] | Record<string, number | null>;
}

export function fromJsonStat(js: unknown, sex: Sex): StatRow[] {
  const d = js as JsonStat;
  const ids = d.id;
  const cats = ids.map((id) => {
    const c = d.dimension[id].category;
    const keys = Array.isArray(c.index) ? c.index : Object.entries(c.index).sort((a, b) => a[1] - b[1]).map(([k]) => k);
    return keys.map((k) => c.label?.[k] ?? k);
  });
  const timeId = d.role?.time?.[0] ?? ids.find((i) => /^TLIST|year/i.test(i))!;
  const metricId = d.role?.metric?.[0] ?? ids.find((i) => /STATISTIC/i.test(i))!;
  const nameId = ids.find((i) => i !== timeId && i !== metricId && cats[ids.indexOf(i)].length > 50)!;
  const iT = ids.indexOf(timeId), iM = ids.indexOf(metricId), iN = ids.indexOf(nameId);
  const strides = ids.map((_, i) => d.size.slice(i + 1).reduce((a, b) => a * b, 1));
  const total = d.size.reduce((a, b) => a * b, 1);
  const get = (k: number) => (Array.isArray(d.value) ? d.value[k] : d.value[String(k)]);
  const rows = new Map<string, StatRow>();
  for (let k = 0; k < total; k++) {
    const v = get(k);
    if (v == null) continue;
    const pos = ids.map((_, i) => Math.floor(k / strides[i]) % d.size[i]);
    const name = cats[iN][pos[iN]];
    const year = Number(String(cats[iT][pos[iT]]).match(/\d{4}/)?.[0]);
    if (!name || !year) continue;
    const key = `${name}|${year}`;
    const row = rows.get(key) ?? { name, sex, year };
    if (/rank/i.test(cats[iM][pos[iM]])) row.rank = v;
    else row.count = v;
    rows.set(key, row);
  }
  return [...rows.values()];
}

export function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
}
