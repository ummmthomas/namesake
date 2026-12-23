export type Gender = "f" | "m" | "u";

export interface Person {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface PairView {
  id: string;
  name: string | null;
  partner: Person | null;
  invite: { token: string; invitee_name: string | null; invitee_email: string | null } | null;
}

export interface Popularity {
  geo: string;
  best: number;
  best_year: number;
  latest: number;
  latest_year: number;
  trend?: [number, number][];
}

/** A personal recommendation: who put the name in this pair's deck, and why. */
export interface Rec {
  by: string | null;
  note: string | null;
}

export interface NameCard {
  id: string;
  name: string;
  gender: Gender;
  origin: string | null;
  pron: string | null;
  meaning: string | null;
  say: string | null;
  curated: boolean;
  best_rank: number | null;
  geos: string[] | null;
  short_forms: string[] | null;
  popularity: Popularity[];
  /** Set while the full popularity record is on its way, or if it couldn't be loaded. */
  popularityIs?: "loading" | "failed";
  rec?: Rec | null;
}

export interface Geo {
  code: string;
  label: string;
  flag: string | null;
  sort: number;
  first_year: number | null;
  last_year: number | null;
}

export interface Prefs {
  genders: Gender[];
  include_curated: boolean;
  origins: string[] | null;
  geos: string[] | null;
  max_rank: number;
  year_from: number;
  shortens: boolean | null; // null = either
  final_min: number;
}

export const G: Record<Gender, { label: string; plural: string; c: string; bg: string }> = {
  f: { label: "Girl", plural: "Girls", c: "var(--f)", bg: "var(--f-bg)" },
  m: { label: "Boy", plural: "Boys", c: "var(--m)", bg: "var(--m-bg)" },
  u: { label: "Unisex", plural: "Unisex", c: "var(--u)", bg: "var(--u-bg)" },
};

export const pairLabel = (p: PairView) =>
  p.name || (p.partner ? `You & ${firstName(p.partner.display_name)}` : p.invite?.invitee_name ? `You & ${firstName(p.invite.invitee_name)} (invited)` : "Just you so far");

export const firstName = (n: string | null | undefined) => (n ?? "").trim().split(/\s+/)[0] || "your partner";
