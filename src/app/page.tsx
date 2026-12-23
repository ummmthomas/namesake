import { Suspense } from "react";
import Loading from "@/components/Loading";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import GoogleButton from "@/components/GoogleButton";
import Brand from "@/components/Brand";

const FAN = [
  { name: "Seren", pron: "SERR-en", g: "Girl", o: "Welsh", c: "var(--f)", bg: "var(--f-bg)" },
  { name: "Ruairí", pron: "ROR-ee", g: "Boy", o: "Irish", c: "var(--m)", bg: "var(--m-bg)" },
  { name: "Saoirse", pron: "SEER-sha", g: "Girl", o: "Irish", c: "var(--f)", bg: "var(--f-bg)" },
];

async function Home() {
  const { user } = await currentUser();
  if (user) redirect("/app");
  return (
    <div className="page">
      <Brand />
      <div className="fan" aria-hidden>
        {FAN.map((n) => (
          <div className="card" key={n.name}>
            <div className="tint" style={{ background: `linear-gradient(${n.bg},transparent)` }} />
            <div className="stamp yes">Yes!</div>
            <div className="pills">
              <span className="pill" style={{ color: n.c }}>
                {n.g}
              </span>
              <span className="pill">{n.o}</span>
            </div>
            <div className="cbody">
              <div className="name">{n.name}</div>
              <div className="pron">
                <span className="txt">
                  <span className="slash">/</span> {n.pron} <span className="slash">/</span>
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="hero" style={{ justifyContent: "flex-start", flex: "none" }}>
        <h1>Find the name you both love.</h1>
        <p>
          Swipe through thousands of baby names on your own phone, with how popular each has been across the UK, Ireland, the US, Canada, Australia
          and France. When you both swipe right, it&apos;s a match.
        </p>
      </div>
      <div style={{ flex: 1 }} />
      <div className="bottomcta">
        <GoogleButton />
        <p className="tip">Sign in, then invite your partner or accept their invite.</p>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  );
}
