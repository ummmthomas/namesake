import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Gender } from "@/lib/types";
import { loadShortForms } from "../../../../scripts/ingest/shorten";

export interface SampleName {
  id: string;
  name: string;
  gender: Gender;
  origin: string | null;
  pron: string | null;
  meaning: string | null;
  say: string | null;
  shortens: boolean;
  short_forms: string[] | null;
}

/** The real hand-picked collection, without the retired names. Its popularity is made up: see `sampleStats`. */
export async function collection(): Promise<SampleName[]> {
  const [txt, shorten] = await Promise.all([readFile(path.join(process.cwd(), "data", "curated.txt"), "utf8"), loadShortForms()]);
  return txt
    .split("\n")
    .filter((l) => l.trim() && !/^[#~]/.test(l))
    .map((l) => {
      const [name, gender, origin, pron, meaning, say] = l.split("|");
      return { id: name.toLowerCase(), name, gender: gender as Gender, origin, pron, meaning, say: say || null, ...shorten(name, pron) };
    });
}
