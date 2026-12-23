// One adapter per official baby-name dataset. Each returns raw StatRows for its geo.
// URLs that embed an edition year are kept here in one place: bump them when a new
// edition is published, or pass `--file <geo>=<path>` to use a file you downloaded.

import { unzipSync, strFromU8 } from "fflate";
import ExcelJS from "exceljs";
import { parseCSV, parseTable, sexFrom, type Cell, type Sex, type StatRow } from "./tabular";
import { getBytes, getJSON, type Request } from "./fetch";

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

const text = async (urlOrPath: string, req?: Request) => new TextDecoder().decode(await getBytes(urlOrPath, req));

/** Adds up counts that a source splits by district. */
function addUp(rows: StatRow[]): StatRow[] {
  const m = new Map<string, StatRow>();
  for (const r of rows) {
    const k = `${r.name}|${r.sex}|${r.year}`, prev = m.get(k);
    if (prev) prev.count = (prev.count ?? 0) + (r.count ?? 0);
    else m.set(k, { ...r });
  }
  return [...m.values()];
}

// PxWeb, the API several statistics offices share
async function pxValues(url: string, code: string) {
  const js = (await getJSON(url)) as { variables: { code: string; values: string[] }[] };
  return js.variables.find((v) => v.code === code)!.values;
}
const pxQuery = (url: string, pick: Record<string, string[]> = {}) =>
  getJSON(url, { body: { query: Object.entries(pick).map(([code, values]) => ({ code, selection: { filter: "item", values } })), response: { format: "json-stat2" } } });

// INE prints names in capitals without accents. These put back the usual Spanish and Catalan spelling.
const ACCENTED = new Map(
  "Aarón Adrià Adrián África Agustín Álex Álvaro Andrés Ángel Ángela Belén César Damián Darío Elías Fabián Germán Héctor Inés Íñigo Iván Jesús Joaquín José Julián Lía Lucía María Martí Martín Matías Máximo Mía Moisés Mónica Nicolás Noé Núria Óscar Ramón Raúl Rocío Rubén Saúl Sebastián Simón Sofía Tomás Valentín Verónica Víctor"
    .split(" ")
    .map((n) => [n.normalize("NFD").replace(/\p{M}/gu, ""), n])
);
const spanish = (raw: string) => titleCase(raw.trim()).split(" ").map((w) => ACCENTED.get(w.normalize("NFD").replace(/\p{M}/gu, "")) ?? w).join(" ");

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
  // Mainland Europe. Only countries whose statistics office publishes yearly counts a program can read.
  {
    geo: {
      code: "at", label: "Austria", flag: "🇦🇹", sort: 21,
      source: "Statistik Austria — Vornamen Neugeborener",
      source_url: "https://data.statistik.gv.at/web/meta.jsp?dataset=OGDEXT_VORNAMEN_1",
    },
    async load({ file, from }) {
      // one row per district, added up here
      const rows = parseCSV(await text(file ?? "https://data.statistik.gv.at/data/OGDEXT_VORNAMEN_1.csv"));
      return addUp(rows.slice(1).filter((r) => Number(r[0]) >= from).map(([y, , s, name, c]) => ({ name, sex: s === "2" ? "f" : "m", year: Number(y), count: Number(c) })));
    },
  },
  {
    geo: {
      code: "be", label: "Belgium", flag: "🇧🇪", sort: 22,
      source: "Statbel — First names of boys and girls since 1995",
      source_url: "https://statbel.fgov.be/en/themes/population/family-names-and-first-names/first-names-boys-and-girls",
    },
    async load() {
      const dir = "https://statbel.fgov.be/sites/default/files/files/documents/bevolking/5.10%20Namen%20en%20voornamen/5.10.%203%20Voornamen%20meisjes%20en%20jongens";
      const out: StatRow[] = [];
      for (const [f, sex] of [["Girls", "f"], ["Boys", "m"]] as const)
        for (const { sheet, rows } of await xlsxRows(await getBytes(`${dir}/Firstnames_${f}_1995-.xlsx`)))
          // a sheet per year; the first three columns are the whole country: rank, name, count
          if (/^(19|20)\d{2}$/.test(sheet.trim())) for (const [, name, c] of rows) if (name && Number(c)) out.push({ name: String(name), sex, year: Number(sheet), count: Number(c) });
      return out;
    },
  },
  {
    geo: {
      code: "ch", label: "Switzerland", flag: "🇨🇭", sort: 23,
      source: "Federal Statistical Office — First names of newborns (BEVNAT)",
      source_url: "https://opendata.swiss/en/dataset/weibliche-vornamen-der-neugeborenen-nach-sprachregion-und-kanton1",
    },
    async load({ from }) {
      const out: StatRow[] = [];
      for (const [flow, sex] of [["DF_BEVNAT_PRENOMS_2", "f"], ["DF_BEVNAT_PRENOMS_1", "m"]] as const) {
        const url = `https://disseminate.stats.swiss/rest/data/CH1.BEVNAT,${flow},1.0.0/8100..A.COUNT?startPeriod=${from}&dimensionAtObservation=AllDimensions`;
        for (const r of parseCSV(await text(url, { accept: "application/vnd.sdmx.data+csv;labels=both" })).slice(1))
          if (r[2]) out.push({ name: r[2].replace(/^\w+:\s*/, ""), sex, year: Number(r[5]), count: Number(r[6]) });
      }
      return out;
    },
  },
  {
    geo: {
      code: "de-be", label: "Berlin", flag: "🇩🇪", sort: 24, // Germany has no official national count
      source: "Land Berlin — Liste der häufigen Vornamen",
      source_url: "https://github.com/berlin/haeufige-vornamen-berlin",
    },
    async load() {
      const out: StatRow[] = [];
      // files before 2017 don't separate first names from middle names, which puts Marie and Sophie on top
      for (let year = 2017; year <= 2023; year++) {
        type Names = Record<string, Record<string, Record<string, number>>>;
        const js = (await getJSON(`https://raw.githubusercontent.com/berlin/haeufige-vornamen-berlin/HEAD/data/${year}/all_names.json`)) as { common_names: Record<string, Names>; rare_names: Names };
        for (const names of [...Object.values(js.common_names), js.rare_names])
          for (const [name, bySex] of Object.entries(names))
            for (const [s, byPosition] of Object.entries(bySex))
              if (byPosition["1"] && (s === "w" || s === "m")) out.push({ name, sex: s === "w" ? "f" : "m", year, count: byPosition["1"] });
      }
      return addUp(out);
    },
  },
  {
    geo: {
      code: "es", label: "Spain", flag: "🇪🇸", sort: 25,
      source: "INE — Nacimientos según el nombre del nacido (one file per year)",
      source_url: "https://www.ine.es/uc/vPHgh7bV",
    },
    async load({ from }) {
      const out: StatRow[] = [];
      for (let year = Math.max(from, 2002); year <= 2025; year++) {
        const sheets = await xlsxRows(await getBytes(`https://www.ine.es/daco/daco42/nombyapel/nomnac${String(year).slice(2)}.xlsx`));
        const rows = sheets.find((s) => /^total/i.test(s.sheet))?.rows ?? [];
        for (const [boy, b, , girl, g] of rows) {
          if (/^total/i.test(String(boy))) continue;
          if (boy && Number(b)) out.push({ name: spanish(String(boy)), sex: "m", year, count: Number(b) });
          if (girl && Number(g)) out.push({ name: spanish(String(girl)), sex: "f", year, count: Number(g) });
        }
      }
      return out;
    },
  },
  {
    geo: {
      code: "dk", label: "Denmark", flag: "🇩🇰", sort: 26,
      source: "Statistics Denmark — Names of newborn children, top 50",
      source_url: "https://www.dst.dk/en/Statistik/emner/borgere/navne/navne-til-nyfoedte",
    },
    async load({ from }) {
      const out: StatRow[] = [];
      for (let year = Math.max(from, 1985); year <= 2025; year++) {
        const html = await text(`https://www.dst.dk/DstDk-Global/sider/ajax.aspx?controlid=%7BE53ECEF3-D45A-4245-9544-1DE42E43A5D6%7D&p1=${year}_${year < 2000 ? 1 : 2}`);
        for (const table of html.split("<table").slice(1)) {
          const sex = /Pigenavne/.test(table) ? "f" : "m";
          for (const [, rank, name, count] of table.matchAll(/<td>(\d+)<\/td>\s*<td>([^<]+)<\/td>\s*<td>([\d.,]+)<\/td>/g))
            out.push({ name, sex, year, rank: Number(rank), count: Number(count.replace(/\D/g, "")) });
        }
      }
      return out;
    },
  },
  {
    geo: {
      code: "no", label: "Norway", flag: "🇳🇴", sort: 27,
      source: "Statistics Norway — table 10467, born persons by name",
      source_url: "https://www.ssb.no/en/statbank/table/10467",
    },
    async load({ from }) {
      const url = "https://data.ssb.no/api/v0/en/table/10467";
      const names = await pxValues(url, "Fornavn"), years = (await pxValues(url, "Tid")).filter((y) => Number(y) >= from);
      const out: StatRow[] = [];
      // codes start with 1 for girls and 2 for boys; asked for apart, since Kim is both
      for (const [prefix, sex] of [["1", "f"], ["2", "m"]] as const)
        out.push(...fromJsonStat(await pxQuery(url, { Fornavn: names.filter((n) => n.startsWith(prefix)), ContentsCode: ["Personer"], Tid: years }), sex));
      return out;
    },
  },
  {
    geo: {
      code: "se", label: "Sweden", flag: "🇸🇪", sort: 28,
      source: "Statistics Sweden — Newborns, first names normally used",
      source_url: "https://www.statistikdatabasen.scb.se/pxweb/en/ssd/START__BE__BE0001__BE0001D/BE0001Nyfodda/",
    },
    async load({ from }) {
      const url = "https://api.scb.se/OV0104/v1/doris/en/ssd/BE/BE0001/BE0001D/BE0001Nyfodda";
      const names = await pxValues(url, "Tilltalsnamn"), years = (await pxValues(url, "Tid")).filter((y) => Number(y) >= from);
      const perCall = Math.floor(150_000 / names.length); // the API's limit on cells
      const out: StatRow[] = [];
      for (const [code, sex] of [["2", "f"], ["1", "m"]] as const)
        for (let i = 0; i < years.length; i += perCall)
          // a few names are garbled at the source: "Ma´rton"
          out.push(...fromJsonStat(await pxQuery(url, { Tilltalsnamn: names, Kon: [code], Tid: years.slice(i, i + perCall) }), sex).filter((r) => !r.name.includes("´")));
      return out;
    },
  },
  {
    geo: {
      code: "fi", label: "Finland", flag: "🇫🇮", sort: 29,
      source: "Digital and Population Data Services Agency — first given names, Finnish-speaking children, top 50",
      source_url: "https://dvv.fi/en/most-popular-children-s-names",
    },
    async load() {
      const dir = "https://dvv.fi/documents/16079645";
      const files: [number, string][] = [
        [2021, "21810433/Etunimet+2021.xlsx/4ab2db23-8e9e-0438-e26a-768e233d26c0"],
        [2022, "21810433/2022+suosituimmat+lasten+etunimet.xlsx/47b16d11-f4d6-3580-6ce6-5f6fc2b90fca"],
        [2023, "208402458/Nimitilasto_2023.xlsx/34d8e7df-d586-29d0-0ad1-643e4eed22f5"],
        [2024, "237889989/Vuonna%202024%20syntyneiden%20lasten%20suosituimmat%20etunimet.xlsx/5349a2aa-7963-b407-1dae-872242412506"],
        [2025, "21810433/Suosituimmat%20lasten%20nimet%202025.xlsx/515140ce-67fb-0974-bf75-d3954901fee3"],
      ];
      const out: StatRow[] = [];
      for (const [year, f] of files) {
        const rows = (await xlsxRows(await getBytes(`${dir}/${f}`))).find((s) => /suomenkieliset/i.test(s.sheet))?.rows ?? [];
        // "all given names" sits beside "first given names": middle names like Maria lead the former
        const group = rows.find((r) => r.some((c) => /^ensimmäiset/i.test(String(c)))) ?? [];
        const start = group.findIndex((c) => /^ensimmäiset/i.test(String(c)));
        const head = rows.find((r) => r.some((c) => String(c).trim() === "Tytöt")) ?? [];
        for (const [label, sex] of [["Tytöt", "f"], ["Pojat", "m"]] as const) {
          const col = head.findIndex((c, i) => start >= 0 && i >= start && String(c).trim() === label);
          if (col < 0) continue;
          for (const r of rows) if (r[col] && Number(r[col + 1])) out.push({ name: String(r[col]), sex, year, count: Number(r[col + 1]) });
        }
      }
      return out;
    },
  },
  {
    geo: {
      code: "is", label: "Iceland", flag: "🇮🇸", sort: 30,
      source: "Statistics Iceland — names of children born in 2021 (the only year published)",
      source_url: "https://statice.is/statistics/population/births-deaths/names/",
    },
    async load() {
      const out: StatRow[] = [];
      for (const [table, sex] of [["MAN11113", "f"], ["MAN11103", "m"]] as const) {
        const url = `https://px.hagstofa.is/pxen/api/v1/en/Ibuar/faeddirdanir/nofn/x_nofneldra/${table}.px`;
        const js = (await getJSON(url)) as { title: string; variables: { code: string; valueTexts: string[] }[] };
        const year = Number(js.title.match(/\d{4}/)?.[0]);
        // "22-24 Áróra/Aurora (43-52)": this year's rank, the spellings, last year's rank
        for (const t of js.variables.find((v) => v.code === "Rank")!.valueTexts) {
          const m = t.match(/^(\d+)(?:-\d+)?\s+([^/(]+)/);
          if (m) out.push({ name: m[2].trim(), sex, year, rank: Number(m[1]) });
        }
      }
      return out;
    },
  },
  {
    geo: {
      code: "pl", label: "Poland", flag: "🇵🇱", sort: 31,
      source: "Ministry of Digital Affairs — Imiona nadawane dzieciom w Polsce",
      source_url: "https://dane.gov.pl/pl/dataset/219,imiona-nadawane-dzieciom-w-polsce",
    },
    async load() {
      const files: { title: string; url: string }[] = [];
      for (let page = 1; ; page++) {
        const js = (await getJSON(`https://api.dane.gov.pl/1.4/datasets/219/resources?per_page=100&page=${page}`)) as {
          data: { attributes: { title: string; format: string; csv_file_url: string | null } }[];
        };
        files.push(...js.data.filter((d) => d.attributes.csv_file_url).map((d) => ({ title: d.attributes.title, url: d.attributes.csv_file_url! })));
        if (js.data.length < 100) break;
      }
      const out: StatRow[] = [];
      for (const { title, url } of files) {
        // whole-country, whole-year, first names only: one file for 2000–2019, then two a year
        const range = /w latach 2000-2019 - imię pierwsze$/i.test(title);
        const year = Number(title.match(/^Imiona (?:żeńskie|męskie) nadane dzieciom w Polsce w (\d{4}) r\. - imię pierwsze$/i)?.[1]);
        if (!range && !(year > 2019)) continue;
        const [head, ...rows] = parseCSV(await text(url));
        const col = (re: RegExp) => head.findIndex((h) => re.test(h.trim()));
        const iN = col(/^imi/i), iS = col(/^p[łl]e/i), iC = col(/^liczba/i), iY = col(/^rok/i);
        for (const r of rows) if (r[iN]) out.push({ name: titleCase(r[iN].trim()), sex: /^k/i.test(r[iS]) ? "f" : "m", year: range ? Number(r[iY]) : year, count: Number(r[iC]) });
      }
      return out;
    },
  },
  {
    geo: {
      code: "si", label: "Slovenia", flag: "🇸🇮", sort: 32,
      source: "Statistical Office of Slovenia — baby boys' and girls' first names",
      source_url: "https://pxweb.stat.si/SiStatData/pxweb/en/Data/-/05X2002S.px",
    },
    async load() {
      const out: StatRow[] = [];
      for (const [table, sex] of [["05X2002S", "f"], ["05X2001S", "m"]] as const)
        out.push(...fromJsonStat(await pxQuery(`https://pxweb.stat.si/SiStatData/api/v1/en/Data/${table}.px`), sex));
      return out;
    },
  },
  {
    geo: {
      code: "ca-on", label: "Ontario", flag: "🇨🇦", sort: 40,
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
      code: "ca-bc", label: "British Columbia", flag: "🇨🇦", sort: 41,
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
      code: "au-nsw", label: "New South Wales", flag: "🇦🇺", sort: 50,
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
      code: "au-qld", label: "Queensland", flag: "🇦🇺", sort: 51,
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

// ---------------------------------------------------------------- JSON-stat (CSO PxStat, PxWeb)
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
  const metricId = d.role?.metric?.[0] ?? ids.find((i) => /STATISTIC|MERITVE/i.test(i))!;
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
