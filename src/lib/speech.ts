"use client";
// Device speech synthesis, ported from the original artifact: picks the best British/Irish
// English voice available, and reads Gaelic/Welsh names from their phonetic spelling.
import type { NameCard } from "./types";

const AS_WRITTEN = new Set("Orla Erin Conor Aidan Declan Brendan Rory Oscar Kevin Brian Desmond Cormac Fintan Finbar Quinn Riley Casey Shea Kerry Tierney Regan Darcy Cara Keela Kathleen Maureen Eileen Noreen Shannon Tiernan Nevin Ultan Mannix Flann Isla Fiona Kirsty Greer Skye Iona Elspeth Isobel Shona Callum Angus Hamish Alistair Finlay Murray Duncan Fraser Malcolm Douglas Fergus Ross Rowan Lennox Blair Logan Cameron Kyle Bonnie Maisie Elsie Kenna Ainslie Rhona Davina Morven Ishbel Gregor Kenneth Graham Gordon Bruce Craig Keir Ramsay Tavish Torquil Grant Niven Lorne Lindsay Leslie Arran Innes Brodie Mackenzie Kerr Leith Struan Euan Megan Bethan Gwen Nia Arthur Gareth Morgan Ellis Gwyneth Glenys Olwen Carys Steffan Maddox Tudor Lloyd Glyn Rhiannon Tegan Seren Wyn Emrys Bryn Idris".split(" "));
const synth = () => (typeof window !== "undefined" ? window.speechSynthesis : undefined);
export const canSpeak = () => !!(synth() && typeof window.SpeechSynthesisUtterance !== "undefined");

const bad = new Set<string>();
let chosen = "";
export const setVoicePref = (v: string) => { chosen = v || ""; };

export function voiceScore(v: SpeechSynthesisVoice) {
  const n = v.name, l = (v.lang || "").replace("_", "-");
  if (!/^en/i.test(l)) return -1;
  let s = 0;
  if (/en-IE/i.test(l)) s += 32; else if (/en-GB/i.test(l)) s += 30; else if (/en-(AU|NZ)/i.test(l)) s += 14; else s += 8;
  if (/premium/i.test(n)) s += 70;
  if (/enhanced|neural|natural/i.test(n)) s += 60;
  if (/online/i.test(n)) s += 40;
  if (/siri/i.test(n)) s += 45;
  if (/google/i.test(n)) s += 25;
  if (/(Daniel|Kate|Serena|Arthur|Martha|Moira|Sonia|Libby|Ryan|Emily|Connor|Thomas)/.test(n)) s += 10;
  if (/compact|espeak|eloquence|novelty|zarvox|albert|bad news|bells|boing|bubbles|cellos|whisper|wobble|jester|organ|superstar|trinoids|grandma|grandpa|rocko|shelley|reed|sandy|eddy|flo|fred|junior|ralph|kathy|bahh/i.test(n)) s -= 100;
  return s;
}

export function englishVoices(): SpeechSynthesisVoice[] {
  const s = synth();
  if (!s) return [];
  return s.getVoices().filter((v) => voiceScore(v) >= 0 && !bad.has(v.voiceURI)).sort((a, b) => voiceScore(b) - voiceScore(a));
}

function pickVoice() {
  const list = englishVoices();
  return (chosen && list.find((v) => v.voiceURI === chosen)) || list[0] || null;
}

export function spokenText(n: Pick<NameCard, "name" | "origin" | "pron" | "say" | "curated">) {
  if (n.say) return n.say;
  if (!n.curated || !n.pron || n.origin === "English" || n.origin === "Cornish" || AS_WRITTEN.has(n.name)) return n.name;
  return n.pron.replace(/\(.*\)/, "").replace(/-/g, "").toLowerCase().trim();
}

let current: SpeechSynthesisUtterance | null = null;
let watch: ReturnType<typeof setTimeout> | undefined;

/** Speaks a name; calls done() when finished. Returns an error message to show, if any. */
export function speak(text: string, done: () => void, onError: (msg: string) => void) {
  const s = synth();
  if (!canSpeak() || !s) { done(); onError("This browser can't play audio"); return; }
  try {
    if (s.speaking || s.pending) s.cancel();
    if (s.paused) s.resume();
    const u = new SpeechSynthesisUtterance(text + ".");
    const v = pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-GB";
    u.rate = 0.92;
    current = u;
    let started = false;
    u.onstart = () => { started = true; clearTimeout(watch); };
    u.onend = () => { clearTimeout(watch); done(); };
    u.onerror = (ev) => {
      clearTimeout(watch);
      done();
      if (ev.error === "interrupted" || ev.error === "canceled") return;
      if (u.voice) { bad.add(u.voice.voiceURI); if (chosen === u.voice.voiceURI) chosen = ""; speak(text, done, onError); }
      else onError(ev.error === "not-allowed" ? "Tap the speaker again to play" : "Couldn't play audio on this device");
    };
    s.speak(u);
    clearTimeout(watch);
    watch = setTimeout(() => {
      if (started) return;
      done();
      try { s.cancel(); } catch {}
      onError("No sound? Check your volume and silent switch");
    }, 3500);
    void current;
  } catch {
    done();
    onError("Couldn't play audio on this device");
  }
}

export function stopSpeaking() {
  try { synth()?.cancel(); } catch {}
}
