import { G, type Geo, type Prefs } from "./types";

/** The part of a member's prefs that chooses names. The shortlist minimum isn't a filter. */
export type Filters = Omit<Prefs, "final_min">;

/** Where names in the British & Irish collection come from. */
export const ORIGINS = ["English", "Irish", "Scottish", "Welsh", "Cornish"];

/** What a new member starts with: the same as the defaults in the member_prefs table. */
export const DEFAULT_PREFS: Prefs = { genders: ["f", "m", "u"], include_curated: true, origins: null, geos: null, max_rank: 500, year_from: 1995, shortens: null, final_min: 4 };

/** Why these filters can't show any names, as a prompt to fix it. Null if they can. */
export const filterProblem = (p: Filters): string | null =>
  !p.genders.length ? "Pick at least one gender"
  : p.geos?.length === 0 && (!p.include_curated || p.origins?.length === 0) ? "Pick a place or the collection"
  : null;

/** Just the filters from a prefs row, so copying a partner's never brings their user id or shortlist minimum along. */
export const pickFilters = (p: Filters): Filters => ({
  genders: p.genders,
  include_curated: p.include_curated,
  origins: p.origins,
  geos: p.geos,
  max_rank: p.max_rank,
  year_from: p.year_from,
  shortens: p.shortens,
});

const placeName = (code: string, geos: Geo[]) => geos.find((g) => g.code === code)?.label ?? code;
const genderText = (p: Filters) =>
  p.genders.length === 3 ? "All names" : (["f", "m", "u"] as const).filter((g) => p.genders.includes(g)).map((g) => G[g].plural).join(" & ");

/** One line, for the bar above the deck: "Girls, top 500 in Ireland". */
export function filterSummary(p: Filters, geos: Geo[]): string {
  const places =
    p.geos === null
      ? geos.length ? "everywhere" : ""
      : p.geos.length ? "in " + p.geos.slice(0, 2).map((g) => placeName(g, geos)).join(", ") + (p.geos.length > 2 ? ` +${p.geos.length - 2}` : "") : "";
  const short = p.shortens === null ? "" : p.shortens ? ", can be shortened" : ", can't be shortened";
  return (places ? `${genderText(p)}, top ${p.max_rank} ${places}` : genderText(p)) + short;
}

/** Every filter in words, one row each. Two members' rows line up, so they can be compared by index. */
export function filterRows(p: Filters, geos: Geo[], origins: string[]): { label: string; value: string }[] {
  const inOrder = (all: string[], some: string[]) => [...all.filter((x) => some.includes(x)), ...some.filter((x) => !all.includes(x))];
  const ranked = p.geos === null || p.geos.length > 0;
  return [
    { label: "Gender", value: genderText(p) },
    { label: "Popular in", value: p.geos === null ? "Everywhere" : inOrder(geos.map((g) => g.code), p.geos).map((g) => placeName(g, geos)).join(", ") || "Off" },
    { label: "How popular", value: ranked ? `Top ${p.max_rank} since ${p.year_from}` : "Off" },
    { label: "Shortened", value: p.shortens === null ? "Either" : p.shortens ? "Can be" : "Can't be" },
    { label: "Collection", value: !p.include_curated ? "Off" : p.origins === null ? "All" : inOrder(origins, p.origins).join(", ") || "None" },
  ];
}

export const sameFilters = (a: Filters, b: Filters, geos: Geo[], origins: string[]) => {
  const rows = filterRows(b, geos, origins);
  return filterRows(a, geos, origins).every((r, i) => r.value === rows[i].value);
};
