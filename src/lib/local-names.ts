/**
 * A name from each European country, by ISO code, to greet visitors from there on the home page.
 * The UK and Ireland aren't here: the names it shows everyone are already Welsh and Irish.
 */
const LOCAL: Record<string, string> = {
  AD: "Meritxell", AL: "Drita", AT: "Leopold", AX: "Linnéa", BA: "Emina", BE: "Lotte", BG: "Boyana", BY: "Alesya",
  CH: "Reto", CY: "Eleni", CZ: "Vojtěch", DE: "Greta", DK: "Søren", EE: "Maarja", ES: "Lucía", FI: "Aino",
  FR: "Élodie", GR: "Eleni", HR: "Zvonimir", HU: "Zsófia", IS: "Sigríður", IT: "Chiara", LI: "Greta", LT: "Rūta",
  LU: "Jang", LV: "Jānis", MC: "Élodie", MD: "Ileana", ME: "Jovana", MK: "Biljana", MT: "Ġorġ", NL: "Sanne",
  NO: "Ingrid", PL: "Zofia", PT: "Inês", RO: "Ileana", RS: "Milica", RU: "Svetlana", SE: "Linnéa", SI: "Matjaž",
  SJ: "Ingrid", SK: "Zuzana", SM: "Chiara", UA: "Oksana", VA: "Chiara", XK: "Drita",
};

/** The local name for a visitor's country, or undefined outside mainland Europe or when we don't know. */
export const localName = (country: string | null | undefined): string | undefined => LOCAL[country?.toUpperCase() ?? ""];
