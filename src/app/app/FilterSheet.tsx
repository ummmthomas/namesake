"use client";
import { useState } from "react";
import { firstName, type Geo, type Person, type Prefs } from "@/lib/types";
import { filterProblem, filterRows, pickFilters, type Filters } from "@/lib/filters";
import Avatar from "@/components/Avatar";
import { CollectionField, GenderField, PlacesField, PopularityField, ShortensField } from "@/components/FilterFields";
import Sheet from "@/components/Sheet";
import { CheckIcon } from "@/components/icons";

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

  const problem = filterProblem(d);
  const field = { value: d, onChange: (change: Partial<Filters>) => setD((f) => ({ ...f, ...change })) };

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
        <button className="btn block" disabled={!!problem} onClick={() => onApply(d)}>
          {problem ?? "Show names"}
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
      <GenderField title="Gender" {...field} />
      <PlacesField title="Popular in" {...field} geos={geos} />
      {!!geos.length && <PopularityField title="How popular" {...field} />}
      <ShortensField title="Shortened" {...field} />
      <p className="tip" style={{ margin: "8px 4px 0" }}>
        Whether a name has a natural short form, like Liv for Olivia. For rarer names it&apos;s a guess from the length.
      </p>
      <CollectionField
        title="British & Irish collection"
        tip={
          <p className="tip" style={{ margin: "-2px 4px 10px" }}>
            Hand-picked names with pronunciations and meanings, popular or not.
          </p>
        }
        {...field}
        origins={origins}
      />
    </Sheet>
  );
}
