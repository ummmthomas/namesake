"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Dangle, FELT, NameTag } from "@/components/Felt";
import { ChevronLeft } from "@/components/icons";
import { RANGES, rangeOf, type Metric, type NameVotes, type RangeKey, type UsageReport } from "@/lib/usage";

const METRICS: { key: Metric; label: string; one: string; many: string }[] = [
  { key: "active", label: "Active people", one: "active person", many: "active people" },
  { key: "joined", label: "Joined", one: "new member", many: "new members" },
  { key: "swipes", label: "Swipes", one: "swipe", many: "swipes" },
  { key: "matches", label: "Matches", one: "match", many: "matches" },
  { key: "ratings", label: "Ratings", one: "rating", many: "ratings" },
  { key: "recommendations", label: "Recommended", one: "recommendation", many: "recommendations" },
];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const num = (n: number) => n.toLocaleString("en-GB");
const count = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;
const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const day = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
const hour = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
const plus = (vars: Record<string, string | number>) => vars as CSSProperties;

/** The smallest tidy whole number that's at least `n` and halves cleanly, for the top of an axis. */
function axisTop(n: number) {
  for (let unit = 1; ; unit *= 10) for (const k of [2, 4, 6, 8, 10, 12, 16]) if (k * unit >= n) return k * unit;
}

function headline({ metrics }: UsageReport, range: RangeKey) {
  const { now, before } = metrics.active;
  const { days } = rangeOf(range);
  if (!days) return now ? `${count(now, "person has", "people have")} used Namesake so far.` : "Nobody has used Namesake yet.";
  const start = now ? `${count(now, "person", "people")} used Namesake in the last ${days} days` : `Nobody used Namesake in the last ${days} days`;
  const change = now - (before ?? 0);
  if (!change) return now ? `${start}, the same as the ${days} before.` : `${start}.`;
  return `${start}, ${num(Math.abs(change))} ${change > 0 ? "more" : "fewer"} than the ${days} before.`;
}

/** One column per day or week. Point at it, or focus it and use the arrow keys, to read a column. */
function Columns({ report, metric }: { report: UsageReport; metric: (typeof METRICS)[number] }) {
  const [at, setAt] = useState<number | null>(null);
  const { days, bucket } = report;
  const { series } = report.metrics[metric.key];
  const top = axisTop(Math.max(...series));
  const last = days.length - 1;
  const when = (i: number) => (bucket === "week" ? `Week of ${day(days[i])}` : day(days[i], { weekday: "short", day: "numeric", month: "short" }));
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(last, Math.floor(((e.clientX - box.left) / box.width) * days.length))));
  };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (at ?? last + 1) - 1, ArrowRight: (at ?? -1) + 1, Home: 0, End: last }[e.key];
    if (e.key === "Escape") setAt(null);
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(last, to)));
  };
  const label = `${metric.label} by ${bucket}`;

  return (
    <div className="colchart">
      <div className="yaxis" aria-hidden>
        {[top, top / 2, 0].map((n) => (
          <span key={n}>{num(n)}</span>
        ))}
      </div>
      <div
        className="plot"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={at ?? last}
        aria-valuetext={`${when(at ?? last)}: ${count(series[at ?? last], metric.one, metric.many)}`}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={key}
      >
        {series.map((n, i) => (
          <i key={days[i]} className={at === null || at === i ? "" : "dim"} style={plus({ "--h": n / top })} />
        ))}
        {at !== null && (
          <div className="readout" style={plus({ "--x": (at + 0.5) / days.length })}>
            <b>{count(series[at], metric.one, metric.many)}</b>
            {when(at)}
          </div>
        )}
      </div>
      <div className="xaxis" aria-hidden>
        <span>{day(days[0])}</span>
        {last > 5 && <span>{day(days[Math.round(last / 2)])}</span>}
        {last > 0 && <span>{day(days[last])}</span>}
      </div>
      <details className="astable">
        <summary>Show as a table</summary>
        <div>
          <table>
            <caption className="unseen">{label}</caption>
            <thead>
              <tr>
                <th scope="col">{bucket === "week" ? "Week of" : "Day"}</th>
                {METRICS.map((m) => (
                  <th scope="col" key={m.key}>
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days
                .map((d, i) => (
                  <tr key={d}>
                    <th scope="row">{day(d)}</th>
                    {METRICS.map((m) => (
                      <td key={m.key}>{num(report.metrics[m.key].series[i])}</td>
                    ))}
                  </tr>
                ))
                .reverse()}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

type Step = [label: string, n: number];

/** Where a flow loses the most, in words. */
function biggestDrop(steps: Step[], one: string, many: string) {
  let at = 1;
  for (let i = 2; i < steps.length; i++) if (steps[i - 1][1] - steps[i][1] > steps[at - 1][1] - steps[at][1]) at = i;
  const lost = steps[at - 1][1] - steps[at][1];
  return lost > 0 ? `The biggest drop is before “${steps[at][0]}”: ${count(lost, one, many)} of ${num(steps[at - 1][1])} got no further.` : "None have dropped out along the way.";
}

/** A flow that narrows as it goes. Each step is as thick as its share of the first, then tapers to the next. */
function Funnel({ steps }: { steps: Step[] }) {
  const first = steps[0][1];
  const part = (n: number) => (first ? n / first : 0);
  return (
    <div className="funnelbox">
      <ol className="funnel">
        {steps.map(([label, n], i) => (
          <li key={label}>
            <div>
              <span>{label}</span>
              <b>{num(n)}</b>
              <small>{share(n, first)}%</small>
            </div>
            <i style={plus({ "--a": part(n), "--b": part(steps[i + 1]?.[1] ?? n) })} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function Panel({ title, note, className = "", children }: { title: string; note?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      <h2>{title}</h2>
      {note && <p>{note}</p>}
      {children}
    </section>
  );
}

/** The best-loved names, pegged out on a line across the sky. */
function Line({ names }: { names: NameVotes[] }) {
  return (
    <ol className="line">
      {names.map((n, i) => (
        <li key={n.name + n.gender}>
          <svg viewBox="0 0 80 62" role="img" aria-label={n.name} style={{ animationDelay: `${i * -1.3}s` }}>
            <path d="M40 0v14" className="peg" />
            <NameTag name={n.name} felt={FELT[i % FELT.length]} />
          </svg>
          <b>{share(n.likes, n.people)}% liked it</b>
          <small>{num(n.people)} people swiped</small>
        </li>
      ))}
    </ol>
  );
}

function Clock({ clock }: { clock: UsageReport["clock"] }) {
  const [at, setAt] = useState<[number, number] | null>(null);
  const grid = DAYS.map(() => Array<number>(24).fill(0));
  let peak: [number, number] = [0, 0];
  for (const [d, h, n] of clock) {
    grid[d - 1][h] = n;
    if (n > grid[peak[0]][peak[1]]) peak = [d - 1, h];
  }
  const most = grid[peak[0]][peak[1]];
  const say = ([d, h]: [number, number]) => `${DAYS[d]}, ${hour(h)} to ${hour((h + 1) % 24)}: ${count(grid[d][h], "swipe", "swipes")}`;
  return (
    <>
      <p>{at ? say(at) : `Busiest on ${DAYS[peak[0]]}s, ${hour(peak[1])} to ${hour((peak[1] + 1) % 24)}`}</p>
      <table className="clock" onPointerLeave={() => setAt(null)}>
        <caption className="unseen">Swipes by weekday and hour</caption>
        <thead>
          <tr>
            <td />
            {[0, 6, 12, 18].map((h) => (
              <th key={h} colSpan={6} scope="colgroup">
                {hour(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((row, d) => (
            <tr key={DAYS[d]}>
              <th scope="row">{DAYS[d].slice(0, 3)}</th>
              {row.map((n, h) => (
                <td key={h} onPointerEnter={() => setAt([d, h])}>
                  <i style={plus({ "--v": n ? 0.15 + (0.85 * n) / most : 0 })} />
                  <span className="unseen">{n}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const Shell = ({ children }: { children: ReactNode }) => (
  <div className="page wide">
    <nav className="navbar">
      <Link className="textbtn" href="/app">
        <ChevronLeft size={22} /> Names
      </Link>
      <span className="title">Analytics</span>
      <span />
    </nav>
    <main>{children}</main>
  </div>
);

/** Shown in place of the numbers when the server can't fetch them. Only the owner gets this far. */
export const DashboardProblem = ({ children }: { children: ReactNode }) => (
  <Shell>
    <div className="dashhead">
      <h1>The numbers couldn’t be loaded</h1>
    </div>
    <Panel title="What to look at">
      <p>{children}</p>
    </Panel>
  </Shell>
);

/** `onRange` replaces going to the server, for the preview. */
export default function Dashboard({ report, range, onRange }: { report: UsageReport; range: RangeKey; onRange?: (r: RangeKey) => void }) {
  const router = useRouter();
  const [loading, start] = useTransition();
  const [picked, setPicked] = useState<Metric>("active");
  const { totals, metrics, journey, invites, names_flow, accounts, loved, passed, clock, cohorts, min_people } = report;
  const go = (r: RangeKey) => (onRange ? onRange(r) : start(() => router.push(`/analytics?days=${r}`, { scroll: false })));
  const during = rangeOf(range).days ? `in the last ${rangeOf(range).days} days` : "so far";

  const people: Step[] = [
    ["Joined", journey.joined],
    ["Set up", journey.set_up],
    ["Swiped", journey.swiped],
    ["Paired up", journey.paired],
    ["Got a match", journey.matched],
    ["Rated one", journey.rated],
  ];
  const asked: Step[] = [
    ["Sent", invites.sent],
    ["Accepted", invites.accepted],
    ["Got a match", invites.matched],
    ["Both rated one", invites.rated],
  ];
  const names: Step[] = [
    ["Swiped", names_flow.swiped],
    ["Liked", names_flow.liked],
    ["Matched", names_flow.matched],
    ["Both rated it", names_flow.rated],
  ];

  return (
    <Shell>
      <header className="dashhead">
        <div>
          <h1>{headline(report, range)}</h1>
          <p>
            {count(totals.members, "member", "members")} and {count(totals.pairs, "complete pair", "complete pairs")} in all.
          </p>
        </div>
        <div className="seg" role="group" aria-label="Period">
          {RANGES.map((r) => (
            <button key={r.key} className={r.key === range ? "on" : ""} aria-pressed={r.key === range} onClick={() => go(r.key)}>
              {r.label}
            </button>
          ))}
        </div>
      </header>

      <div className="dash" aria-busy={loading}>
        <section className="panel usage" aria-label="Usage">
          <div className="metrics" role="group" aria-label="Show in the chart">
            {METRICS.map(({ key, label }) => {
              const { now, before } = metrics[key];
              const change = before === null ? null : now - before;
              return (
                <button key={key} aria-pressed={key === picked} onClick={() => setPicked(key)}>
                  <span>{label}</span>
                  <b>{num(now)}</b>
                  {change !== null && <small>{change ? `${change > 0 ? "Up" : "Down"} ${num(Math.abs(change))}` : "No change"}</small>}
                </button>
              );
            })}
          </div>
          <Columns report={report} metric={METRICS.find((m) => m.key === picked)!} />
        </section>

        <Panel title="From joining to rating" className="full" note={journey.joined ? `People who joined ${during}. ${biggestDrop(people, "person", "people")}` : `Nobody joined ${during}.`}>
          {journey.joined > 0 && <Funnel steps={people} />}
        </Panel>

        <Panel title="From invite to match" note={invites.sent ? `Invites sent ${during}. ${biggestDrop(asked, "invite", "invites")}` : `No invites were sent ${during}.`}>
          {invites.sent > 0 && (
            <>
              <Funnel steps={asked} />
              <p>
                Not accepted: {num(invites.waiting)} still waiting, {num(invites.declined)} declined, {num(invites.expired)} expired.
                {invites.median_hours !== null &&
                  ` Half of those accepted were accepted within ${invites.median_hours < 48 ? count(Math.max(1, Math.round(invites.median_hours)), "hour", "hours") : `${Math.round(invites.median_hours / 24)} days`}.`}
              </p>
            </>
          )}
        </Panel>

        <Panel title="From swipe to shortlist" note={names_flow.swiped ? `Names swiped ${during}, counted once for each pair. ${biggestDrop(names, "name", "names")}` : `No names were swiped ${during}.`}>
          {names_flow.swiped > 0 && <Funnel steps={names} />}
        </Panel>

        <section className="lovednames">
          <h2>Best-loved names</h2>
          {loved.length ? (
            <Line names={loved} />
          ) : (
            <div className="panel none">
              <Dangle piece="moon" />
              <p>A name hangs here once {min_people} people have swiped it and at least half liked it.</p>
            </div>
          )}
          {passed.length > 0 && (
            <p>
              Passed on most: {passed.map((n) => `${n.name} (${share(n.likes, n.people)}% liked it)`).join(", ")}.
            </p>
          )}
        </section>

        <Panel title="Coming back" note="People who were active again, by the week they joined. This covers the last 8 weeks, whichever period is picked.">
          {cohorts.length ? (
            <table className="cohorts">
              <thead>
                <tr>
                  <th scope="col">Joined</th>
                  <th scope="col">People</th>
                  {[1, 2, 3, 4].map((w) => (
                    <th scope="col" key={w}>
                      {w === 1 ? "1 week on" : `${w} weeks`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cohorts.map((c) => (
                  <tr key={c.week}>
                    <th scope="row">{day(c.week)}</th>
                    <td>{num(c.size)}</td>
                    {c.back.map((n, i) => (
                      <td key={i}>{n === null ? <span className="unseen">Too soon</span> : <span className="heat" style={plus({ "--v": n / c.size })}>{share(n, c.size)}%</span>}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>Nobody has joined in the last 8 weeks.</p>
          )}
        </Panel>

        <Panel title="When people swipe">{clock.length ? <Clock clock={clock} /> : <p>No swipes {during}.</p>}</Panel>

        <Panel
          title="Accounts"
          className="full"
          note={accounts.length ? (accounts.length < totals.members ? `The newest ${num(accounts.length)} of ${num(totals.members)}, whichever period is picked.` : "Everyone with an account, newest first, whichever period is picked.") : "Nobody has an account yet."}
        >
          {accounts.length > 0 && (
            <ul className="accounts" tabIndex={0} aria-label="Accounts">
              {accounts.map((a, i) => (
                <li key={i}>
                  <span>{a.name ?? "No name given"}</span>
                  <small>{day(a.joined, { day: "numeric", month: "short", year: "numeric" })}</small>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <p className="gfoot">
        Each step of a funnel counts only those that also reached every step before it. Active means someone swiped, rated, recommended a name or sent an invite. Just opening the app isn’t recorded. Reset swipes, replaced invites and deleted accounts drop out of these numbers. Names are listed only after {min_people} people have swiped them, so nobody’s
        private swipes show, and names members added themselves are left out. Times are UK time.
      </p>
    </Shell>
  );
}
