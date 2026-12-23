// Finds a name's origin, meaning and pronunciation on Wikipedia and Wiktionary. Everything here
// is a suggestion: the member checks it in the form before it goes on a card.
import type { Gender } from "./types";

export interface Draft {
  gender: Gender | null;
  origin: string | null;
  pron: string | null;
  meaning: string | null;
  sources: { label: string; url: string }[];
  /** Neither site answered, so "nothing found" would be wrong. */
  failed: boolean;
}

const HEADERS = { "User-Agent": "baby-names-app/1.0" };

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { headers: HEADERS, cache: "no-store", signal: AbortSignal.timeout(6000) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- pronunciation
const VOWEL: Record<string, string> = {
  "iː": "ee", i: "ee", "ɪə": "eer", ɪ: "i", "eɪ": "ay", "ɛə": "air", "eə": "air", "ɛː": "air", ɛ: "e", e: "e", "æ": "a", a: "a", "aɪ": "eye", "aʊ": "ow",
  "ɑː": "ah", "ɑ": "ah", "ɒ": "o", "ɔː": "aw", "ɔ": "aw", "ɔɪ": "oy", "oʊ": "oh", "əʊ": "oh", o: "oh", "ʊ": "uu", "ʊə": "oor", "uː": "oo", u: "oo", "ʌ": "u", "ɜː": "ur", "ɜ": "ur", "ɝ": "ur", "ɚ": "er", "ə": "uh",
};
const CONS: Record<string, string> = { "tʃ": "ch", "dʒ": "j", "ʃ": "sh", "ʒ": "zh", "θ": "th", "ð": "th", "ŋ": "ng", j: "y", "ɹ": "r", "ɡ": "g", x: "kh", "ɫ": "l", "ɾ": "t" };
const PLAIN = "bdfghklmnprstvwz";
const ONSETS = new Set("bl br dr dw fl fr gl gr kl kr kw pl pr sk sl sm sn sp st sw tr tw thr shr spr str skr spl skw".split(" "));

/** /ˈzænθi/ → ZAN-thee, in the same style as the rest of the cards. Null if any sound isn't recognised. */
export function respell(ipa: string): string | null {
  let s = ipa.normalize("NFC").replace(/[/[\]\s‿ˌ͡]/g, (c) => (c === "ˌ" ? "." : "")).replace(/\([^)]*\)/g, "").replace(/[̩̯ʰ]/g, "");
  s = s.replace(/ˈ/g, ".ˈ").replace(/^\.+/, "");
  const syl: { on: string[]; v: string; coda: string[]; stress: boolean }[] = [];
  for (const chunk of s.split(".").filter(Boolean)) {
    const stressed = chunk.startsWith("ˈ");
    let rest = chunk.replace(/^ˈ/, ""), first = true, pend: string[] = [];
    while (rest) {
      const v = [2, 1].map((k) => rest.slice(0, k)).find((k) => k && VOWEL[k]);
      const c = v ? undefined : [2, 1].map((k) => rest.slice(0, k)).find((k) => k && (CONS[k] || (k.length === 1 && PLAIN.includes(k))));
      if (!v && !c) return null;
      rest = rest.slice((v ?? c)!.length);
      if (c) {
        pend.push(CONS[c] ?? c);
        continue;
      }
      if (!first) {
        // share the consonants out: as many as English allows start the next syllable
        const prev = syl[syl.length - 1];
        const take = pend.length < 2 ? pend.length : ONSETS.has(pend.slice(-3).join("")) ? 3 : ONSETS.has(pend.slice(-2).join("")) ? 2 : 1;
        prev.coda.push(...pend.slice(0, pend.length - take));
        pend = pend.slice(pend.length - take);
      }
      syl.push({ on: pend, v: VOWEL[v!], coda: [], stress: stressed && first });
      pend = [];
      first = false;
    }
    if (pend.length) {
      if (!syl.length) return null;
      syl[syl.length - 1].coda.push(...pend);
    }
  }
  if (!syl.length || syl.length > 7) return null;
  // a short stressed vowel keeps the next consonant: ZAN-thee, not ZA-nthee
  syl.forEach((x, i) => {
    const next = syl[i + 1];
    if (x.stress && !x.coda.length && next?.on.length === 1 && ["a", "e", "i", "o", "u", "uu"].includes(x.v)) x.coda.push(next.on.shift()!);
  });
  const alone = syl.length === 1;
  return syl
    .map((x) => {
      const t = x.on.join("") + (x.v === "eye" && x.on.length ? "y" : x.v) + x.coda.join("");
      return x.stress || alone ? t.toUpperCase() : t;
    })
    .join("-");
}

// ---------------------------------------------------------------- origin and meaning
const ORIGIN_WORDS =
  "Irish|Scottish Gaelic|Scottish|Welsh|Cornish|Breton|Old English|English|Ancient Greek|Greek|Latin|Hebrew|Arabic|Persian|Turkish|Sanskrit|Hindi|Punjabi|Urdu|Tamil|Old Norse|Norse|Norwegian|Swedish|Danish|Finnish|Icelandic|Dutch|Germanic|German|French|Occitan|Italian|Spanish|Portuguese|Basque|Catalan|Russian|Ukrainian|Polish|Czech|Slavic|Hungarian|Romanian|Armenian|Georgian|Albanian|Japanese|Chinese|Korean|Vietnamese|Hawaiian|Maori|Māori|Yoruba|Igbo|Akan|Swahili|Zulu|Aramaic|Celtic|American";
const TIDY: Record<string, string> = { "Ancient Greek": "Greek", "Old English": "English", "Scottish Gaelic": "Scottish", "Old Norse": "Norse", "Celtic languages": "Celtic", "Germanic languages": "Germanic", Maori: "Māori" };
const tidy = (o: string) => TIDY[o] ?? o;

const clean = (s: string) => {
  const t = s.replace(/\s+/g, " ").replace(/^[\s,;:.]+|[\s,;:.]+$/g, "");
  return t.length < 2 || t.length > 80 ? null : t[0].toUpperCase() + t.slice(1);
};

/** The meaning, from an encyclopedia's opening paragraph. Only quoted glosses: they're short and rarely misread. */
export function meaningFrom(text: string): string | null {
  const q = `["“'‘]([^"”“'’‘]{2,70})["”'’]`;
  for (const re of [new RegExp(`(?:meaning|means|mean|meant|translates? (?:as|to)|lit\\.|literally|signif(?:ies|ying))[^."“'‘]{0,40}${q}`, "i"), new RegExp(`(?:derived|derives|comes?|from)[^."“‘]{0,90}\\(?["“‘]([^"”“’‘]{2,70})["”’]`, "i")]) {
    const m = text.match(re);
    if (!m) continue;
    // two-part names: from īs ("ice") and hiltja ("battle")
    const second = text.slice(m.index! + m[0].length).match(/^\)?\s*(?:and|\+)\s[^."“;,]{0,40}\(["“]([^"”]{2,40})["”]\)/);
    return clean(second ? `${m[1]}, ${second[1]}` : m[1]);
  }
  return null;
}

const isNamePage = (text: string, cats: string[]) => cats.some((c) => /given names/i.test(c)) || /\b(?:given|first|personal|feminine|masculine|female|male|unisex) name\b|\bis a (?:\w+ )?name\b/i.test(text.slice(0, 400));

export function originFrom(text: string): string | null {
  const m = text.slice(0, 500).match(new RegExp(`\\b(${ORIGIN_WORDS})\\b[^.]{0,60}\\b(?:name|origin|word|mythology)\\b`)) ?? text.slice(0, 500).match(new RegExp(`\\bfrom (?:the )?(${ORIGIN_WORDS})\\b`));
  return m ? tidy(m[1]) : null;
}

export function genderFrom(text: string, cats: string[]): Gender | null {
  const has = (re: RegExp) => cats.some((c) => re.test(c)) || re.test(text.slice(0, 300));
  if (has(/unisex/i)) return "u";
  const f = has(/\b(?:feminine|female)\b/i), m = has(/\b(?:masculine|male)\b/i);
  return f && m ? "u" : f ? "f" : m ? "m" : null;
}

interface WikiPage { title: string; missing?: boolean; extract?: string; categories?: { title: string }[] }

export async function lookupName(name: string): Promise<Draft> {
  const t = encodeURIComponent(name);
  const [wp, wk] = await Promise.all([
    getJson<{ query?: { pages?: WikiPage[] } }>(
      `https://en.wikipedia.org/w/api.php?action=query&prop=extracts%7Ccategories&exintro=1&explaintext=1&exlimit=max&redirects=1&cllimit=max&titles=${t}_(given_name)%7C${t}_(name)%7C${t}&format=json&formatversion=2`
    ),
    getJson<{ parse?: { title: string; wikitext?: string } }>(`https://en.wiktionary.org/w/api.php?action=parse&page=${t}&prop=wikitext&format=json&formatversion=2`),
  ]);
  const d: Draft = { gender: null, origin: null, pron: null, meaning: null, sources: [], failed: !wp && !wk };

  const pages = (wp?.query?.pages ?? [])
    .filter((p) => !p.missing && p.extract)
    .map((p) => ({ title: p.title, text: p.extract!, cats: (p.categories ?? []).map((c) => c.title) }))
    // a redirect to another spelling, or a page about a place or plant, isn't about this name
    .filter((p) => p.title.toLowerCase().startsWith(name.toLowerCase()));
  const page = pages.find((p) => /\((?:given )?name\)$/.test(p.title)) ?? pages.find((p) => isNamePage(p.text, p.cats)) ?? pages.find((p) => /mythology|legend/i.test(p.text.slice(0, 200)));
  if (page) {
    d.gender = genderFrom(page.text, page.cats.filter((c) => /given names/i.test(c)));
    d.origin = originFrom(page.text);
    d.meaning = meaningFrom(page.text);
  }

  const wt = wk?.parse?.wikitext ?? "";
  const given = [...wt.matchAll(/\{\{given name\|en\|([^}]*)\}\}/g)].map((m) => m[1].split("|"));
  if (given.length) {
    const sexes = new Set(given.flatMap((g) => g.filter((x) => /^(?:female|male|unisex)$/.test(x))));
    d.gender ??= sexes.has("unisex") || sexes.size > 1 ? "u" : sexes.has("female") ? "f" : sexes.has("male") ? "m" : null;
    const from = given.map((g) => g.find((x) => x.startsWith("from="))?.slice(5).split(/[,<]/)[0].trim()).find((x) => x && !/surnames|place names|coinages/i.test(x));
    if (from && /^[\p{L} ]{3,40}$/u.test(from)) d.origin ??= tidy(from);
  }
  const ipa = given.length || page ? wt.match(/\{\{IPA\|en\|(\/[^/|}]+\/)/)?.[1] : undefined;
  if (ipa) d.pron = respell(ipa);

  if (page && (d.origin || d.meaning || d.gender)) d.sources.push({ label: "Wikipedia", url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}` });
  if (given.length || d.pron) d.sources.push({ label: "Wiktionary", url: `https://en.wiktionary.org/wiki/${t}` });
  return d;
}
