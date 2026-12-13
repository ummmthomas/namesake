"use client";
import { useState } from "react";
import { G, type Gender, type Geo, type Prefs } from "@/lib/types";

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

export default function FilterSheet({
  open,
  prefs,
  geos,
  origins,
  onClose,
  onApply,
}: {
  open: boolean;
  prefs: Prefs;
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

  return (
    <>
      <div className={`scrim${open ? " open" : ""}`} onClick={onClose} />
      <div className={`sheet${open ? " open" : ""}`} role="dialog" aria-label="Filters" aria-hidden={!open}>
        <div className="grab" />
        <div className="scroll">
          <h3>
            Gender
            <button onClick={() => setD({ ...d, genders: d.genders.length === 3 ? [] : ["f", "m", "u"] })}>{d.genders.length === 3 ? "Clear" : "Select all"}</button>
          </h3>
          <div className="wrap">
            {(["f", "m", "u"] as Gender[]).map((g) => {
              const on = d.genders.includes(g);
              return (
                <button
                  key={g}
                  className="gchip"
                  style={on ? { borderColor: G[g].c, background: G[g].bg, color: G[g].c } : { color: "var(--muted)" }}
                  onClick={() => setD({ ...d, genders: toggle(d.genders, g) })}
                >
                  {G[g].plural}
                </button>
              );
            })}
          </div>

          <h3>
            Popular in
            <span>
              <button onClick={() => setD({ ...d, geos: null })}>All</button> &nbsp;·&nbsp; <button onClick={() => setD({ ...d, geos: [] })}>None</button>
            </span>
          </h3>
          {geos.length ? (
            <div className="wrap">
              {geos.map((g) => (
                <button key={g.code} className={`ochip ${selGeos.includes(g.code) ? "on" : ""}`} onClick={() => setD({ ...d, geos: norm(toggle(selGeos, g.code), allGeos) })}>
                  {g.flag} {g.label}
                  {g.first_year && <small>{g.first_year}–{g.last_year}</small>}
                </button>
              ))}
            </div>
          ) : (
            <p className="tip">No popularity data has been loaded yet. Run the ingest script to add it.</p>
          )}
          {!!geos.length && (
            <>
              <div className="seg" style={{ marginTop: 10 }}>
                {RANKS.map(([k, l]) => (
                  <button key={k} className={d.max_rank === k ? "on" : ""} onClick={() => setD({ ...d, max_rank: k })}>
                    {l}
                  </button>
                ))}
              </div>
              <div className="seg" style={{ marginTop: 6 }}>
                {SINCE.map(([k, l]) => (
                  <button key={k} className={d.year_from === k ? "on" : ""} onClick={() => setD({ ...d, year_from: k })}>
                    {l}
                  </button>
                ))}
              </div>
            </>
          )}

          <h3>
            British &amp; Irish collection
            <button onClick={() => setD({ ...d, include_curated: !d.include_curated })}>{d.include_curated ? "Turn off" : "Turn on"}</button>
          </h3>
          <p className="tip" style={{ marginTop: -4 }}>
            Hand-picked names with pronunciations and meanings, popular or not.
          </p>
          {d.include_curated && (
            <div className="wrap">
              {origins.map((o) => (
                <button key={o} className={`ochip ${selOrigins.includes(o) ? "on" : ""}`} onClick={() => setD({ ...d, origins: norm(toggle(selOrigins, o), origins) })}>
                  {o}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="sheetfoot">
          <button className="btn block" disabled={!valid} onClick={() => onApply(d)}>
            {!d.genders.length ? "Pick at least one gender" : noSource ? "Pick at least one place or the collection" : "Show names"}
          </button>
        </div>
      </div>
    </>
  );
}
