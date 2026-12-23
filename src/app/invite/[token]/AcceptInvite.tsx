"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { firstName } from "@/lib/types";

export default function AcceptInvite({ token, inviterName }: { token: string; inviterName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <>
      <button
        className="btn block"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr("");
          const { data: pairId, error } = await supabaseBrowser().rpc("accept_invite", { p_token: token });
          if (error) {
            setErr(error.message);
            setBusy(false);
            return;
          }
          router.push(`/onboarding?filters=${pairId}`);
          router.refresh();
        }}
      >
        {busy ? "Pairing you up…" : `Pair up with ${firstName(inviterName)}`}
      </button>
      {err && <p className="err">{err}</p>}
    </>
  );
}
