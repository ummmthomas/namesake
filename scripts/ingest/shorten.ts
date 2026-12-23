import { readFile } from "node:fs/promises";
import path from "node:path";

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Syllables, from the pronunciation when we have one ("KWEE-va" is 2), else a count of vowel groups. */
export function syllables(name: string, pron?: string | null) {
  if (pron) return pron.replace(/\(.*\)/, "").trim().split(/[-\s]+/).length;
  // two marked vowels side by side are said separately: Zoë, Léa
  const w = fold(name.replace(/([aeiou])([ëïé])/gi, "$1-$2")).replace(/^y/, "").replace(/([^aeiouyl])es?$/, "$1").replace(/([aeiouy])le$/, "$1l");
  const groups = w.match(/[aeiouy]+/g) ?? [];
  // "ia", "io", "ua" and "eo" are usually two beats: O-liv-i-a, Le-o
  const split = groups.filter((g, i) => /^(ia|io|ua|eo|ea)$/.test(g) && i === groups.length - 1 && w.endsWith(g)).length;
  return Math.max(1, groups.length + split);
}

/**
 * Judges whether a name can be shortened. Listed names give their short forms; the rest go by
 * length, since nearly every name of three or more syllables gets cut down.
 */
export async function loadShortForms() {
  const listed = new Map<string, string[]>();
  const never = new Set<string>();
  for (const line of (await readFile(path.join("data", "short-forms.txt"), "utf8")).split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (line.startsWith("!")) {
      line.slice(1).split(/\s+/).forEach((n) => never.add(fold(n)));
      continue;
    }
    const [names, forms] = line.split(":");
    if (!forms) throw new Error(`short-forms.txt: no short forms in "${line}"`);
    for (const n of names.trim().split(/\s+/)) if (!listed.has(fold(n))) listed.set(fold(n), forms.split(",").map((f) => f.trim()));
  }
  for (const n of never) if (listed.has(n)) throw new Error(`short-forms.txt: ${n} is listed both ways`);

  return (name: string, pron?: string | null): { shortens: boolean; short_forms: string[] | null } => {
    const k = fold(name);
    if (never.has(k)) return { shortens: false, short_forms: null };
    // Beth isn't short for Beth
    const forms = listed.get(k)?.filter((f) => fold(f) !== k);
    if (forms?.length) return { shortens: true, short_forms: forms };
    // double-barrelled names shorten to either half
    return { shortens: /[\s-]/.test(name.trim()) || syllables(name, pron) >= 3, short_forms: null };
  };
}
