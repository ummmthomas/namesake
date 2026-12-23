import { useEffect, useState } from "react";

const DUCK_LEAVES = 480; // ms, as long as .blank.leaving takes in globals.css

/**
 * Hands over from the blank card to the real one, which lies exactly underneath: the duck is pulled up
 * and the name comes in. `dealt` is the card to bring in that way. Cards that were already here, and
 * the ones after it, just show.
 */
export function useDeal(waiting: boolean, topId?: string) {
  const [s, setS] = useState({ waiting, leaving: false, drop: false, dealt: undefined as string | undefined });
  if (s.waiting !== waiting) setS({ waiting, leaving: !waiting, drop: waiting || s.drop, dealt: waiting ? undefined : topId });
  else if (s.dealt && s.dealt !== topId) setS({ ...s, dealt: undefined });

  const { leaving } = s;
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setS((x) => ({ ...x, leaving: false })), DUCK_LEAVES);
    return () => clearTimeout(t);
  }, [leaving]);

  return { blank: waiting || leaving, leaving, drop: s.drop, dealt: s.dealt };
}
