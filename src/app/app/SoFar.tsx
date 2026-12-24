"use client";
import { G, type NameCard } from "@/lib/types";
import { Bone } from "@/components/Skeleton";
import { SpeakButton } from "./Card";

const RECENT = 30;

function Names({ title, names, loading, empty, onAll }: { title: string; names: NameCard[]; loading: boolean; empty: string; onAll: () => void }) {
  return (
    <section>
      <header>
        <h2>
          {title} {!loading && <span className="n">{names.length}</span>}
        </h2>
        {!!names.length && (
          <button className="textbtn" onClick={onAll} aria-label={`See all: ${title}`}>
            See all
          </button>
        )}
      </header>
      {loading ? (
        <div role="status" aria-label="Loading">
          <Bone w="60%" h={18} style={{ margin: "14px 0" }} />
          <Bone w="45%" h={18} style={{ margin: "14px 0" }} />
        </div>
      ) : names.length ? (
        <ul>
          {names.slice(0, RECENT).map((n) => (
            <li key={n.id}>
              <span className="dot" style={{ background: G[n.gender].c }} />
              <b>{n.name}</b>
              <SpeakButton n={n} small />
            </li>
          ))}
        </ul>
      ) : (
        <p>{empty}</p>
      )}
    </section>
  );
}

/** Beside the deck on roomy screens: what the swiping has added up to, newest first. Hidden by CSS elsewhere. */
export default function SoFar({
  loading,
  matches,
  likes,
  partnerName,
  onShow,
}: {
  loading: boolean;
  matches: NameCard[];
  likes: NameCard[];
  partnerName: string | null;
  onShow: (list: "matches" | "likes") => void;
}) {
  return (
    <aside className="sofar" aria-label="Your names so far">
      {partnerName && <Names title="Matches" names={matches} loading={loading} empty={`Names you and ${partnerName} both like land here.`} onAll={() => onShow("matches")} />}
      <Names title="Your likes" names={likes} loading={loading} empty="Names you like land here." onAll={() => onShow("likes")} />
    </aside>
  );
}
