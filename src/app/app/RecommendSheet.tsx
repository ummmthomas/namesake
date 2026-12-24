"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { G, type Gender, type NameCard, type Rec } from "@/lib/types";
import { haptic } from "@/lib/haptics";
import type { Lookup } from "../api/lookup/route";
import Sheet from "@/components/Sheet";
import { CheckIcon } from "@/components/icons";
import { LookupSkeleton, PicksSkeleton } from "@/components/Skeleton";
import { SpeakButton, localPop, notCharted, popLine, useUI } from "./Card";

interface Form {
  gender: Gender | null;
  origin: string;
  pron: string;
  meaning: string;
  note: string;
}
interface Pick {
  name_id: string;
  gender: Gender;
  origin: string | null;
  meaning: string | null;
  note: string | null;
  names: { name: string } | null;
}
const BLANK: Form = { gender: null, origin: "", pron: "", meaning: "", note: "" };

/** Add a name of your own to this pair's deck, or bring back ones you've added before. */
export default function RecommendSheet({
  open,
  pairId,
  partnerName,
  inDeck,
  onClose,
  onChanged,
  rehearsal,
}: {
  open: boolean;
  pairId: string;
  partnerName: string | null;
  inDeck: Record<string, Rec>;
  onClose: () => void;
  onChanged: (added: string[], removed?: string) => Promise<void>;
  /** Stands in for the database, and for /api/lookup, in the local previews. */
  rehearsal?: ReturnType<typeof supabaseBrowser>;
}) {
  const sb = rehearsal ?? supabaseBrowser();
  const { geos, home, meId, toast } = useUI();
  const [tab, setTab] = useState<"new" | "saved">("new");
  const [name, setName] = useState("");
  const [found, setFound] = useState<Lookup | null>(null);
  const [f, setF] = useState<Form>(BLANK);
  const [busy, setBusy] = useState<"" | "lookup" | "save">("");
  const [err, setErr] = useState("");
  const [picks, setPicks] = useState<Pick[]>([]);
  const [loadingPicks, setLoadingPicks] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);

  const loadPicks = useCallback(async () => {
    const { data } = await sb.from("picks").select("name_id, gender, origin, meaning, note, names(name)").order("created_at", { ascending: false });
    setPicks((data ?? []) as unknown as Pick[]);
    setLoadingPicks(false);
  }, [sb]);
  useEffect(() => {
    // async load: state is only set after the await resolves
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) void loadPicks();
  }, [open, loadPicks]);

  const reset = () => {
    setName("");
    setFound(null);
    setF(BLANK);
    setErr("");
  };

  const lookUp = async (e: FormEvent) => {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur(); // put the phone keyboard away
    setBusy("lookup");
    setErr("");
    try {
      let l: Lookup;
      if (rehearsal) l = (await rehearsal.rpc("lookup_name", { p_name: name.trim() })).data as Lookup;
      else {
        const r = await fetch(`/api/lookup?name=${encodeURIComponent(name.trim())}`);
        if (r.status === 400) return setErr("That doesn't look like a name. Use letters only.");
        if (!r.ok) throw new Error();
        l = (await r.json()) as Lookup;
      }
      setFound(l);
      setF((old) => ({ gender: l.draft.gender, origin: l.draft.origin ?? "", pron: l.draft.pron ?? "", meaning: l.draft.meaning ?? "", note: old.note }));
    } catch {
      setErr("Couldn't look that up. Check your connection and try again.");
    } finally {
      setBusy("");
    }
  };

  const add = async () => {
    if (!found || !f.gender) return;
    setBusy("save");
    setErr("");
    const { data, error } = await sb.rpc("recommend_name", {
      p_pair: pairId, p_name: found.name, p_gender: f.gender, p_origin: f.origin, p_pron: f.pron, p_meaning: f.meaning, p_note: f.note,
    });
    if (error) setErr(error.message);
    else {
      haptic(12);
      await onChanged([data as string]);
      toast(`${found.name} added to the deck`);
      reset();
      onClose();
    }
    setBusy("");
  };

  const reuse = async () => {
    setBusy("save");
    setErr("");
    const { data, error } = await sb.rpc("reuse_picks", { p_pair: pairId, p_names: chosen });
    if (error) setErr(error.message);
    else {
      await onChanged(chosen);
      toast(`${data} ${data === 1 ? "name" : "names"} added to the deck`);
      setChosen([]);
      onClose();
    }
    setBusy("");
  };

  const takeOut = async (p: Pick) => {
    const { error } = await sb.rpc("withdraw_pick", { p_pair: pairId, p_name: p.name_id });
    if (error) return setErr(error.message);
    await onChanged([], p.name_id);
  };
  const forget = async (p: Pick) => {
    const { error } = await sb.from("picks").delete().eq("name_id", p.name_id);
    if (error) return setErr("Couldn't delete that. Try again.");
    setChosen((c) => c.filter((x) => x !== p.name_id));
    setPicks((l) => l.filter((x) => x.name_id !== p.name_id));
  };

  const charted = found?.known?.popularity ?? [];
  const pop = localPop(charted, geos, home);
  const preview: NameCard | null = found && {
    ...(found.known ?? { id: "", curated: false, say: null, best_rank: null, geos: null, short_forms: null, popularity: [] }),
    name: found.name, gender: f.gender ?? "u", origin: f.origin || null, pron: f.pron || null, meaning: f.meaning || null, rec: { by: null, note: null },
  };
  const gaps = found && [!f.origin && "origin", !f.pron && "pronunciation", !f.meaning && "meaning"].filter(Boolean);
  const who = partnerName ?? "your partner";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label="Recommend a name"
      title="Recommend a name"
      headerAction={
        <button className="textbtn muted" onClick={onClose}>
          Cancel
        </button>
      }
      footer={
        tab === "new" ? (
          found && (
            <button className="btn block" disabled={!f.gender || !!busy} onClick={add}>
              {!f.gender ? "Pick girl, boy or unisex" : busy === "save" ? "Adding…" : `Add ${found.name} to our deck`}
            </button>
          )
        ) : (
          !!picks.length && (
            <button className="btn block" disabled={!chosen.length || !!busy} onClick={reuse}>
              {!chosen.length ? "Choose names to add" : `Add ${chosen.length} to this deck`}
            </button>
          )
        )
      }
    >
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === "new"} className={tab === "new" ? "on" : ""} onClick={() => setTab("new")}>
          New name
        </button>
        <button role="tab" aria-selected={tab === "saved"} className={tab === "saved" ? "on" : ""} onClick={() => setTab("saved")}>
          Your names {!loadingPicks && <span className="n">{picks.length}</span>}
        </button>
      </div>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}

      {tab === "new" ? (
        <>
          <h3>Name</h3>
          <form className="lookup" onSubmit={lookUp}>
            <input
              className="field"
              aria-label="Name"
              value={name}
              maxLength={30}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              onChange={(e) => {
                setName(e.target.value);
                setFound(null);
              }}
            />
            <button className="btn ghost" disabled={name.trim().length < 2 || !!busy}>
              Look up
            </button>
          </form>
          {busy === "lookup" ? (
            <LookupSkeleton />
          ) : !found ? (
            <p className="tip">
              We&apos;ll find its popularity, origin, meaning and pronunciation where we can. Only you and {who} will see it, marked as your personal recommendation.
            </p>
          ) : (
            <>
              <p className="tip" role="status">
                {found.draft.failed
                  ? "The look-up sites didn't answer. Fill in what you know, or try again in a minute."
                  : gaps?.length
                    ? `Check these details. We couldn't find the ${gaps.join(", ").replace(/, ([^,]*)$/, " or $1")}, so add ${gaps.length > 1 ? "them" : "it"} if you know.`
                    : "Check these details before you add it."}
                {!!found.draft.sources.length && (
                  <>
                    {" "}From{" "}
                    {found.draft.sources.map((s, i) => (
                      <span key={s.url}>
                        {i > 0 && " and "}
                        <a href={s.url} target="_blank" rel="noreferrer">
                          {s.label}
                        </a>
                      </span>
                    ))}
                    .
                  </>
                )}
              </p>
              <h3>Popularity</h3>
              <div className="facts">
                {pop.length ? pop.map((p) => <div key={p.geo}>{popLine(p, geos)}</div>) : <span className="muted">{notCharted(geos, charted.length ? home : undefined)}</span>}
              </div>
              <h3>Gender</h3>
              <div className="wrap">
                {(["f", "m", "u"] as Gender[]).map((g) => (
                  <button
                    key={g}
                    className="gchip"
                    aria-pressed={f.gender === g}
                    style={f.gender === g ? { borderColor: G[g].c, background: G[g].bg, color: G[g].c } : undefined}
                    onClick={() => setF({ ...f, gender: g })}
                  >
                    {f.gender === g && <CheckIcon size={16} />}
                    {G[g].label}
                  </button>
                ))}
              </div>
              <h3>Pronunciation</h3>
              <div className="withbtn">
                <input className="field" aria-label="Pronunciation" placeholder="SEER-sha" maxLength={60} value={f.pron} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setF({ ...f, pron: e.target.value })} />
                {preview && <SpeakButton n={preview} />}
              </div>
              <h3>Meaning</h3>
              <input className="field" aria-label="Meaning" maxLength={160} value={f.meaning} onChange={(e) => setF({ ...f, meaning: e.target.value })} />
              <h3>Origin</h3>
              <input className="field" aria-label="Origin" maxLength={40} value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value })} />
              <h3>Why you love it (optional)</h3>
              <textarea className="field" aria-label="Why you love it" maxLength={200} placeholder={`${who[0].toUpperCase() + who.slice(1)} will see this on the card`} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
              <p className="tip">It goes straight into your likes, so it&apos;s a match if {who} likes it too.</p>
            </>
          )}
        </>
      ) : loadingPicks ? (
        <PicksSkeleton />
      ) : !picks.length ? (
        <p className="tip">Names you recommend are kept here, so you can add them to any of your other pairs.</p>
      ) : (
        <>
          <p className="tip" style={{ marginBottom: 10 }}>
            Every name you&apos;ve recommended, in any pair. Only you can see this list.
          </p>
          <div className="rows">
            {picks.map((p) => {
              const here = inDeck[p.name_id];
              const on = chosen.includes(p.name_id);
              const label = p.names?.name ?? "";
              const info = (
                <span className="info">
                  <b>{label}</b>
                  <small>{here ? "In this deck" : [G[p.gender].label, p.origin, p.meaning].filter(Boolean).join(", ")}</small>
                </span>
              );
              return (
                <div className="pickrow" key={p.name_id}>
                  {here ? (
                    <span className="main">{info}</span>
                  ) : (
                    <button className="main" role="checkbox" aria-checked={on} aria-label={label} onClick={() => setChosen(on ? chosen.filter((x) => x !== p.name_id) : [...chosen, p.name_id])}>
                      <span className="box">
                        <CheckIcon size={14} />
                      </span>
                      {info}
                    </button>
                  )}
                  {here ? (
                    here.by === meId && (
                      <button className="textbtn" aria-label={`Take ${label} out of this deck`} onClick={() => takeOut(p)}>
                        Take out
                      </button>
                    )
                  ) : (
                    <button className="textbtn muted" aria-label={`Delete ${label} from your names`} onClick={() => forget(p)}>
                      Delete
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}
