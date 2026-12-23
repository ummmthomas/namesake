"use client";
import { useState, type ReactNode } from "react";
import type { Geo } from "@/lib/types";
import { filterProblem, ORIGINS, pickFilters, type Filters } from "@/lib/filters";
import { haptic } from "@/lib/haptics";
import { ChevronLeft } from "@/components/icons";
import Blanket from "@/components/Blanket";
import { CollectionField, GenderField, PlacesField, PopularityField, ShortensField } from "@/components/FilterFields";
import { Screen } from "@/components/Nursery";
import Sky from "@/components/Sky";

type Stage = "gender" | "places" | "popularity" | "shortens" | "collection";

/** The filters each stage sets. Skipping a stage puts these back to how they were. */
const SETS: Record<Stage, (f: Filters) => Partial<Filters>> = {
  gender: (f) => ({ genders: f.genders }),
  places: (f) => ({ geos: f.geos }),
  popularity: (f) => ({ max_rank: f.max_rank, year_from: f.year_from }),
  shortens: (f) => ({ shortens: f.shortens }),
  collection: (f) => ({ include_curated: f.include_curated, origins: f.origins }),
};

/** How popular only means something once there's a place to be popular in. */
const stagesFor = (f: Filters, geos: Geo[]): Stage[] => [
  "gender",
  ...(geos.length ? (["places"] as const) : []),
  ...(geos.length && f.geos?.length !== 0 ? (["popularity"] as const) : []),
  "shortens",
  "collection",
];

/** Setting up name filters, one question at a time. Any of them can be skipped, or all of them. */
export default function FilterSteps({
  me,
  partner,
  initial,
  geos,
  onSave,
  onDone,
  onBack,
}: {
  me: string;
  partner?: string | null;
  initial: Filters;
  geos: Geo[];
  onSave: (f: Filters) => Promise<{ error: { message: string } | null }>;
  onDone: () => void;
  onBack?: () => void;
}) {
  const [saved] = useState(() => pickFilters(initial));
  const [d, setD] = useState(saved);
  const [stage, setStage] = useState<Stage | null>(null); // null: the introduction
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const stages = stagesFor(d, geos);
  const at = stage ? stages.indexOf(stage) : -1;
  const last = at === stages.length - 1;

  function go(next: Stage | null, way: "fwd" | "back") {
    haptic(8);
    setErr("");
    setDir(way);
    setStage(next);
  }

  async function advance(f: Filters) {
    setD(f);
    const list = stagesFor(f, geos);
    const next = list[(stage ? list.indexOf(stage) : -1) + 1];
    if (next) return go(next, "fwd");
    setErr("");
    setBusy(true);
    if (JSON.stringify(f) !== JSON.stringify(saved)) {
      const { error } = await onSave(f);
      if (error) {
        setErr("Couldn\u2019t save your filters. Check your connection and try again.");
        setBusy(false);
        return;
      }
    }
    onDone();
  }

  function skip() {
    if (!stage) return;
    const f = { ...d, ...SETS[stage](saved) };
    // with no places picked, the collection is the only source of names left
    void advance(stage === "collection" && filterProblem(f) ? { ...f, include_curated: true, origins: null } : f);
  }

  const back = busy ? undefined : stage ? () => go(stages[at - 1] ?? null, "back") : onBack;
  const field = { value: d, onChange: (change: Partial<Filters>) => setD((f) => ({ ...f, ...change })) };
  const problem = (stage === "gender" && !d.genders.length) || last ? filterProblem(d) : null;

  const ask = (title: string, about: ReactNode, control: ReactNode) => (
    <Screen
      title={title}
      foot={
        <>
          <button className="btn block" disabled={busy || !!problem} onClick={() => advance(d)}>
            {busy ? "Saving…" : problem ?? (last ? "Start swiping" : "Next")}
          </button>
          <button className="textbtn" disabled={busy} onClick={skip}>
            Skip this one
          </button>
        </>
      }
    >
      <p>{about}</p>
      {control}
      {err && <p className="err" role="alert">{err}</p>}
    </Screen>
  );

  return (
    <div className="ob">
      <Sky me={me} partner={partner} steps={stage ? { at, of: stages.length } : undefined}>
        {back && (
          <button className="iconbtn obback" aria-label="Back" onClick={back}>
            <ChevronLeft size={26} />
          </button>
        )}
      </Sky>

      <Blanket screen={`filters-${stage ?? "intro"}`} way={dir}>
        {!stage && (
          <Screen
            title="What kind of names do you like?"
            foot={
              <>
                <button className="btn block" onClick={() => go(stages[0], "fwd")}>
                  Choose my filters
                </button>
                <button className="textbtn" onClick={onDone}>
                  Skip for now
                </button>
              </>
            }
          >
            <p>A few quick questions decide which names you&apos;ll see. Skip any you don&apos;t mind about.</p>
            <p>Nothing&apos;s fixed. You can change your filters at any time from the bar above the names.</p>
          </Screen>
        )}
        {stage === "gender" && ask("Girls, boys or both?", "Unisex names are used for either.", <GenderField {...field} />)}
        {stage === "places" &&
          ask(
            "Popular where?",
            d.geos?.length === 0 ? "With no places picked, you\u2019ll only see our British & Irish collection." : "You\u2019ll see names from these places\u2019 popularity charts.",
            <PlacesField {...field} geos={geos} />
          )}
        {stage === "popularity" && ask("How popular?", "Top 100 keeps to the best known. Top 1000 lets in rarer names. Pick how far back to look, too.", <PopularityField {...field} />)}
        {stage === "shortens" && ask("Should it shorten?", "Some names have a natural short form, like Liv for Olivia. For rarer names we guess from the length.", <ShortensField {...field} />)}
        {stage === "collection" &&
          ask("Add our British & Irish collection?", "Hand-picked names with pronunciations and meanings, popular or not.", <CollectionField {...field} origins={ORIGINS} />)}
      </Blanket>
    </div>
  );
}
