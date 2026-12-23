"use client";
import { useState } from "react";
import { firstName, G, type Gender, type Geo, type Person, type Prefs } from "@/lib/types";
import { filterRows, pickFilters } from "@/lib/filters";
import Avatar from "@/components/Avatar";
import Sheet from "@/components/Sheet";
import { CheckIcon } from "@/components/icons";

const RANKS = [
  [100, "Top 100"],
  [500, "Top 500"],
  [1000, "Top 1000"],
] as const;
const SINCE = [
  [1995, "Since 1995"],
  [2005, "Since 2005"],
  [2015, "Since 2015"],
] as const;
const SHORTENS = [
  [null, "Either"],
  [true, "Can be"],
  [false, "Can't be"],
] as const;

export default function FilterSheet({
  open,
  prefs,
  partner,
  partnerPrefs,
  geos,
  origins,
  onClose,
  onApply,
}: {
  open: boolean;
  prefs: Prefs;
  partner: Person | null;
  partnerPrefs: Prefs | null;
  geos: Geo[];
  origins: string[];
  onClose: () => void;
  onApply: (p: Prefs) => void;
}) {
  const [d, setD] = useState(prefs);
  // start each opening from the saved filters
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setD(prefs);
  }

  const allGeos = geos.map((g) => g.code);
  const selGeos = d.geos ?? allGeos;
  const selOrigins = d.origins ?? origins;
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const norm = <T,>(list: T[], all: T[]) => (list.length === all.length ? null : list);

  const noSource = !d.include_curated && !selGeos.length;
  const valid = d.genders.length > 0 && !noSource;

  const mine = filterRows(d, geos, origins);
  const theirs = partner && partnerPrefs ? filterRows(partnerPrefs, geos, origins) : null;
  const same = !!theirs?.every((r, i) => r.value === mine[i].value);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label="Filters"
      title="Filters"
      headerAction={
        <button className="textbtn muted" onClick={onClose}>
          Cancel
        </button>
      }
      footer={
        <button className="btn block" disabled={!valid} onClick={() => onApply(d)}>
          {!d.genders.length ? "Pick at least one gender" : noSource ? "Pick a place or the collection" : "Show names"}
        </button>
      }
    >
      {partner && partnerPrefs && theirs && (
        <section className="theirs" aria-label={`${firstName(partner.display_name)}'s filters`}>
          <div className="who">
            <Avatar name={partner.display_name} url={partner.avatar_url} />
            <b>{firstName(partner.display_name)}&apos;s filters</b>
            {same ? (
              <span className="same">
                <CheckIcon size={16} /> Same as yours
              </span>
            ) : (
              <button className="textbtn" onClick={() => setD({ ...d, ...pickFilters(partnerPrefs) })}>
                Use these
              </button>
            )}
          </div>
          <dl>
            {theirs.map((r, i) => {
              const differs = r.value !== mine[i].value;
              return (
                <div key={r.label} className={differs ? "differs" : undefined}>
                  <dt>{r.label}</dt>
                  <dd>
                    {r.value}
                    {differs && <span className="sr"> (different from yours)</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
          {!same && <p className="tip">Bold is where you differ. The closer your filters, the more names you&apos;ll both see.</p>}
        </section>
      )}
      <h3>
        Gender
        <button className="textbtn" onClick={() => setD({ ...d, genders: d.genders.length === 3 ? [] : ["f", "m", "u"] })}>
          {d.genders.length === 3 ? "Clear" : "Select all"}
        </button>
      </h3>
      <div className="wrap">
        {(["f", "m", "u"] as Gender[]).map((g) => {
          const on = d.genders.includes(g);
          return (
            <button
              key={g}
              className="gchip"
              aria-pressed={on}
              style={on ? { borderColor: G[g].c, background: G[g].bg, color: G[g].c } : undefined}
              onClick={() => setD({ ...d, genders: toggle(d.genders, g) })}
            >
              {on && <CheckIcon size={16} />}
              {G[g].plural}
            </button>
          );
        })}
      </div>

      <h3>
        Popular in
        <span>
          <button className="textbtn" onClick={() => setD({ ...d, geos: d.geos === null ? [] : null })}>
            {d.geos === null ? "Clear" : "Select all"}
          </button>
        </span>
      </h3>
      {geos.length ? (
        <div className="wrap">
          {geos.map((g) => {
            const on = selGeos.includes(g.code);
            return (
              <button key={g.code} className={`ochip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => setD({ ...d, geos: norm(toggle(selGeos, g.code), allGeos) })}>
                {g.flag} {g.label}
                {g.first_year && (
                  <small>
                    {g.first_year}–{g.last_year}
                  </small>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="tip">No popularity data has been loaded yet. Run the ingest script to add it.</p>
      )}
      {!!geos.length && (
        <>
          <h3>How popular</h3>
          <div className="seg" role="radiogroup" aria-label="How popular">
            {RANKS.map(([k, l]) => (
              <button key={k} role="radio" aria-checked={d.max_rank === k} className={d.max_rank === k ? "on" : ""} onClick={() => setD({ ...d, max_rank: k })}>
                {l}
              </button>
            ))}
          </div>
          <div className="seg" role="radiogroup" aria-label="Since" style={{ marginTop: 8 }}>
            {SINCE.map(([k, l]) => (
              <button key={k} role="radio" aria-checked={d.year_from === k} className={d.year_from === k ? "on" : ""} onClick={() => setD({ ...d, year_from: k })}>
                {l}
              </button>
            ))}
          </div>
        </>
      )}

      <h3>Shortened</h3>
      <div className="seg" role="radiogroup" aria-label="Can the name be shortened">
        {SHORTENS.map(([k, l]) => (
          <button key={l} role="radio" aria-checked={d.shortens === k} className={d.shortens === k ? "on" : ""} onClick={() => setD({ ...d, shortens: k })}>
            {l}
          </button>
        ))}
      </div>
      <p className="tip" style={{ margin: "8px 4px 0" }}>
        Whether a name has a natural short form, like Liv for Olivia. For rarer names it&apos;s a guess from the length.
      </p>

      <h3>
        British &amp; Irish collection
        <button className="textbtn" onClick={() => setD({ ...d, include_curated: !d.include_curated })}>
          {d.include_curated ? "Turn off" : "Turn on"}
        </button>
      </h3>
      <p className="tip" style={{ margin: "-2px 4px 10px" }}>
        Hand-picked names with pronunciations and meanings, popular or not.
      </p>
      {d.include_curated && (
        <div className="wrap">
          {origins.map((o) => {
            const on = selOrigins.includes(o);
            return (
              <button key={o} className={`ochip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => setD({ ...d, origins: norm(toggle(selOrigins, o), origins) })}>
                {o}
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
