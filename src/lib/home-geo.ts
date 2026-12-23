import type { Geo } from "./types";

/** Charts to use for each country (ISO code), best first. Germany only publishes Berlin's. */
const COUNTRY: Record<string, string[]> = {
  GB: ["ew", "sc", "ni"], IM: ["ew"], JE: ["ew"], GG: ["ew"], IE: ["ie"], US: ["us"], PR: ["us"],
  FR: ["fr"], MC: ["fr"], AT: ["at"], BE: ["be"], CH: ["ch"], LI: ["ch"], DE: ["de-be"], ES: ["es"], DK: ["dk"],
  NO: ["no"], SJ: ["no"], SE: ["se"], FI: ["fi"], AX: ["fi"], IS: ["is"], PL: ["pl"], SI: ["si"],
  CA: ["ca-on", "ca-bc"], AU: ["au-nsw", "au-qld"],
};

/** Parts of a country with charts of their own (ISO 3166-2). */
const REGION: Record<string, string> = { "GB-SCT": "sc", "GB-NIR": "ni", "CA-BC": "ca-bc", "AU-QLD": "au-qld" };

/** The charts for where someone is, from those we've loaded. Undefined if we don't know, or have none for there. */
export function homeGeo(country: string | null, region: string | null, geos: Geo[]): string | undefined {
  const c = country?.toUpperCase() ?? "";
  const own = REGION[`${c}-${region?.toUpperCase()}`];
  return [...(own ? [own] : []), ...(COUNTRY[c] ?? [])].find((code) => geos.some((g) => g.code === code));
}
