"use client";
// Device speech synthesis: picks the best voice available in the accent the name comes from,
// and reads Gaelic/Welsh names from their phonetic spelling.
import type { NameCard } from "./types";

const AS_WRITTEN = new Set("Orla Erin Conor Aidan Declan Brendan Rory Oscar Kevin Brian Desmond Cormac Fintan Finbar Quinn Riley Casey Shea Kerry Tierney Regan Darcy Cara Keela Kathleen Maureen Eileen Noreen Shannon Tiernan Nevin Ultan Mannix Flann Isla Fiona Kirsty Greer Skye Iona Elspeth Isobel Shona Callum Angus Hamish Alistair Finlay Murray Duncan Fraser Malcolm Douglas Fergus Ross Rowan Lennox Blair Logan Cameron Kyle Bonnie Maisie Elsie Kenna Ainslie Rhona Davina Morven Ishbel Gregor Kenneth Graham Gordon Bruce Craig Keir Ramsay Tavish Torquil Grant Niven Lorne Lindsay Leslie Arran Innes Brodie Mackenzie Kerr Leith Struan Euan Megan Bethan Gwen Nia Arthur Gareth Morgan Ellis Gwyneth Glenys Olwen Carys Steffan Maddox Tudor Lloyd Glyn Rhiannon Tegan Seren Wyn Emrys Bryn Idris".split(" "));
const synth = () => (typeof window !== "undefined" ? window.speechSynthesis : undefined);
export const canSpeak = () => !!(synth() && typeof window.SpeechSynthesisUtterance !== "undefined");

const bad = new Set<string>();
let chosen = "";
export const setVoicePref = (v: string) => {
  chosen = v || "";
  synth()?.getVoices(); // browsers load the list on first ask, so ask before the first tap
};

// ---------------------------------------------------------------- accents
export type Accent = "gb" | "ie" | "sct" | "cy" | "us" | "au" | "fr" | "de" | "es" | "da" | "no" | "sv" | "fi" | "is" | "pl" | "sl";
const LANG: Record<Accent, string> = { gb: "en-GB", ie: "en-IE", sct: "en-GB", cy: "cy-GB", us: "en-US", au: "en-AU", fr: "fr-FR", de: "de-DE", es: "es-ES", da: "da-DK", no: "nb-NO", sv: "sv-SE", fi: "fi-FI", is: "is-IS", pl: "pl-PL", sl: "sl-SI" };
/** Where to look when the device has no voice in that accent. */
const FALLBACK: Accent[] = ["gb", "ie", "au", "us"];
const BY_ORIGIN: Record<string, Accent> = { English: "gb", Cornish: "gb", Irish: "ie", Scottish: "sct", Welsh: "cy", French: "fr", American: "us", Australian: "au" };
// Belgium and Switzerland are left out: they speak several languages, so charting there says nothing about the accent
const BY_GEO: Record<string, Accent> = { ew: "gb", sc: "sct", ni: "ie", ie: "ie", us: "us", "ca-on": "us", "ca-bc": "us", "au-nsw": "au", "au-qld": "au", fr: "fr", at: "de", "de-be": "de", es: "es", dk: "da", no: "no", se: "sv", fi: "fi", is: "is", pl: "pl", si: "sl" };

/** A name's accent: its origin if we know it, else the one part of the world it charts in, else English. */
export function accentOf(n: Pick<NameCard, "origin" | "geos">): Accent {
  if (n.origin && BY_ORIGIN[n.origin]) return BY_ORIGIN[n.origin];
  const from = new Set((n.geos ?? []).map((g) => BY_GEO[g]).filter(Boolean));
  const [only] = from;
  return from.size === 1 && only ? only : "gb";
}

type VoiceInfo = Pick<SpeechSynthesisVoice, "name" | "lang">;
export function voiceAccent(v: VoiceInfo): Accent | null {
  const l = (v.lang || "").replace("_", "-").toLowerCase();
  if (/^en/.test(l) && (/sct|scot/.test(l) || /scot|\bfiona\b/i.test(v.name))) return "sct";
  if (/^en-ie/.test(l)) return "ie";
  if (/^en-gb/.test(l)) return "gb";
  if (/^cy/.test(l)) return "cy";
  if (/^en-(us|ca)/.test(l)) return "us";
  if (/^en-(au|nz)/.test(l)) return "au";
  if (/^fr-fr/.test(l)) return "fr";
  if (/^es-es/.test(l)) return "es";
  if (/^(nb|no)\b/.test(l)) return "no";
  const own = l.match(/^(de|da|sv|fi|is|pl|sl)\b/)?.[1];
  if (own) return own as Accent;
  return null;
}

/** How natural a voice sounds, whatever its accent. Novelty voices are below zero. */
function quality(v: VoiceInfo) {
  const n = v.name;
  let s = 0;
  if (/premium/i.test(n)) s += 70;
  if (/enhanced|neural|natural/i.test(n)) s += 60;
  if (/online/i.test(n)) s += 40;
  if (/siri/i.test(n)) s += 45;
  if (/google/i.test(n)) s += 25;
  if (/(Daniel|Kate|Serena|Arthur|Martha|Moira|Sonia|Libby|Ryan|Emily|Connor|Thomas|Samantha|Karen)/.test(n)) s += 10;
  if (/compact/i.test(n)) s -= 5;
  if (/espeak|eloquence|novelty|zarvox|albert|bad news|bells|boing|bubbles|cellos|whisper|wobble|jester|organ|superstar|trinoids|grandma|grandpa|rocko|shelley|reed|sandy|eddy|flo\b|fred|junior|ralph|kathy|bahh/i.test(n)) s -= 300;
  return s;
}

const usable = () => (synth()?.getVoices() ?? []).filter((v) => !bad.has(v.voiceURI) && quality(v) > -100);
const best = <T extends VoiceInfo>(list: T[], a: Accent) => list.filter((v) => voiceAccent(v) === a).sort((x, y) => quality(y) - quality(x))[0];

/** English voices to choose from in Settings, British first. */
export function englishVoices(): SpeechSynthesisVoice[] {
  const rank = (v: VoiceInfo) => ["gb", "ie", "sct", "au", "us"].indexOf(voiceAccent(v) ?? "") >>> 0;
  return usable().filter((v) => /^en/i.test(v.lang)).sort((a, b) => rank(a) - rank(b) || quality(b) - quality(a));
}

/** The voice for an accent. `pick` is the member's own choice: it reads English names, and stands in for missing accents. */
export function voiceFor<T extends VoiceInfo & { voiceURI: string }>(list: T[], accent: Accent, pick: string): T | null {
  const own = pick ? list.find((v) => v.voiceURI === pick) : undefined;
  if (own && (accent === "gb" || voiceAccent(own) === accent)) return own;
  const match = best(list, accent);
  if (match) return match;
  if (own) return own;
  for (const a of FALLBACK) {
    const v = best(list, a);
    if (v) return v;
  }
  return null;
}

/** The accents this device can speak, for Settings. */
export const deviceAccents = () => new Set(usable().map(voiceAccent));

type Spoken = Pick<NameCard, "name" | "origin" | "pron" | "say" | "curated" | "geos" | "rec">;
export function spokenText(n: Spoken, voice: Accent | null = null) {
  // a Welsh voice reads Welsh spelling properly; the phonetic version is for English voices
  if (voice && !LANG[voice].startsWith("en")) return n.name;
  // someone wrote out how to say this one, so take them at their word
  if (n.rec && !n.curated && n.pron) return phonetic(n.pron);
  if (n.say) return n.say;
  if (!n.curated || !n.pron || n.origin === "English" || n.origin === "Cornish" || AS_WRITTEN.has(n.name)) return n.name;
  return phonetic(n.pron);
}
const phonetic = (pron: string) => pron.replace(/\(.*\)/, "").replace(/-/g, "").toLowerCase().trim();

let current: SpeechSynthesisUtterance | null = null;
let watch: ReturnType<typeof setTimeout> | undefined;

/** Speaks a name in its own accent; calls done() when finished, and onError() with a message to show. */
export function speakName(n: Spoken, done: () => void, onError: (msg: string) => void) {
  const s = synth();
  if (!canSpeak() || !s) { done(); onError("This browser can't play audio"); return; }
  try {
    if (s.speaking || s.pending) s.cancel();
    if (s.paused) s.resume();
    const accent = accentOf(n);
    const v = voiceFor(usable(), accent, chosen);
    const u = new SpeechSynthesisUtterance(spokenText(n, v && voiceAccent(v)) + ".");
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = accent === "cy" ? "en-GB" : LANG[accent];
    u.rate = 0.92;
    current = u;
    let started = false;
    u.onstart = () => { started = true; clearTimeout(watch); };
    u.onend = () => { clearTimeout(watch); done(); };
    u.onerror = (ev) => {
      clearTimeout(watch);
      done();
      if (ev.error === "interrupted" || ev.error === "canceled") return;
      if (u.voice) { bad.add(u.voice.voiceURI); if (chosen === u.voice.voiceURI) chosen = ""; speakName(n, done, onError); }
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
