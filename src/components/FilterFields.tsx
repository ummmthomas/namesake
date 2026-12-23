import type { ReactNode } from "react";
import { G, type Gender, type Geo } from "@/lib/types";
import type { Filters } from "@/lib/filters";
import { CheckIcon } from "./icons";

/*
 * The controls for each filter, shared by the filter sheet and onboarding. Give one a `title` when it sits
 * among others; leave it out when the screen's own heading says what it's for.
 */

interface Field {
  value: Filters;
  onChange: (change: Partial<Filters>) => void;
  title?: ReactNode;
}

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

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
/** Everything picked is saved as null, so places and origins added later are included too. */
const norm = <T,>(list: T[], all: T[]) => (list.length === all.length ? null : list);

function Head({ title, action, onAction }: { title?: ReactNode; action?: string; onAction?: () => void }) {
  const button = action && (
    <button className="textbtn" onClick={onAction}>
      {action}
    </button>
  );
  if (!title) return button ? <div className="fieldact">{button}</div> : null;
  return (
    <h3>
      {title}
      {button}
    </h3>
  );
}

function Segments<T extends string | number | boolean | null>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={l} role="radio" aria-checked={value === k} className={value === k ? "on" : ""} onClick={() => onPick(k)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function GenderField({ value, onChange, title }: Field) {
  const all = value.genders.length === 3;
  return (
    <>
      <Head title={title} action={all ? "Clear" : "Select all"} onAction={() => onChange({ genders: all ? [] : ["f", "m", "u"] })} />
      <div className="wrap">
        {(["f", "m", "u"] as Gender[]).map((g) => {
          const on = value.genders.includes(g);
          return (
            <button
              key={g}
              className="gchip"
              aria-pressed={on}
              style={on ? { borderColor: G[g].c, background: G[g].bg, color: G[g].c } : undefined}
              onClick={() => onChange({ genders: toggle(value.genders, g) })}
            >
              {on && <CheckIcon size={16} />}
              {G[g].plural}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function PlacesField({ value, onChange, title, geos }: Field & { geos: Geo[] }) {
  const all = geos.map((g) => g.code);
  const picked = value.geos ?? all;
  return (
    <>
      <Head title={title} action={value.geos === null ? "Clear" : "Select all"} onAction={() => onChange({ geos: value.geos === null ? [] : null })} />
      {geos.length ? (
        <div className="wrap">
          {geos.map((g) => {
            const on = picked.includes(g.code);
            return (
              <button key={g.code} className={`ochip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => onChange({ geos: norm(toggle(picked, g.code), all) })}>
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
    </>
  );
}

export function PopularityField({ value, onChange, title }: Field) {
  return (
    <>
      <Head title={title} />
      <div className="segs">
        <Segments label="How popular" options={RANKS} value={value.max_rank} onPick={(max_rank) => onChange({ max_rank })} />
        <Segments label="Since" options={SINCE} value={value.year_from} onPick={(year_from) => onChange({ year_from })} />
      </div>
    </>
  );
}

export function ShortensField({ value, onChange, title }: Field) {
  return (
    <>
      <Head title={title} />
      <Segments label="Can the name be shortened" options={SHORTENS} value={value.shortens} onPick={(shortens) => onChange({ shortens })} />
    </>
  );
}

export function CollectionField({ value, onChange, title, tip, origins }: Field & { tip?: ReactNode; origins: string[] }) {
  const picked = value.origins ?? origins;
  return (
    <>
      <Head title={title} action={value.include_curated ? "Turn off" : "Turn on"} onAction={() => onChange({ include_curated: !value.include_curated })} />
      {tip}
      {value.include_curated && (
        <div className="wrap">
          {origins.map((o) => {
            const on = picked.includes(o);
            return (
              <button key={o} className={`ochip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => onChange({ origins: norm(toggle(picked, o), origins) })}>
                {o}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
