// Crowd feedback, voice shouts, mashup/loop-roll planning, request
// slotting — pure logic for the AI DJ's crowd-reading layer.
import { seedHash } from "./aiDj.js";
import { keyCompatibility } from "./setSequencer.js";

// Crowd heat 0..100, starts neutral-hot for a party.
export function applyCrowdFeedback(heat = 55, kind) {
  if (kind === "hot") return Math.min(100, heat + 18);
  if (kind === "cold") return Math.max(0, heat - 22);
  return heat;
}
export function decayCrowd(heat = 55, seconds = 30) {
  // Drift back toward neutral so old feedback doesn't rule forever.
  const pull = Math.min(1, seconds / 240);
  return Math.round(heat + (55 - heat) * pull);
}
export function crowdState(heat = 55) {
  return heat >= 72 ? "hot" : heat <= 38 ? "cold" : "warm";
}
// How crowd heat shifts mix timing: hot holds the peak, cold rescues.
export function crowdMixShift(heat = 55) {
  const s = crowdState(heat);
  if (s === "hot") return { earliest: 14, target: 18, latest: 22, rescue: 16,
    reason: "crowd is hot 🔥 — holding the peak longer" };
  if (s === "cold") return { earliest: -18, target: -22, latest: -18, rescue: -14,
    reason: "crowd cooling 😐 — mixing sooner into a bigger anthem" };
  return { earliest: 0, target: 0, latest: 0, rescue: 0, reason: "crowd is warm — normal read" };
}

// Voice DJ shouts (speechSynthesis in the UI). Hinglish + English.
export const SHOUT_LINES = [
  "Make some noise!", "Haath upar!", "Kya baat hai!", "Are you ready?",
  "Ek aur baar!", "DJ ko pyaar do!", "Hands in the air!", "Chalo chalo chalo!",
  "Ye wala sabke liye!", "Feel the drop!", "Nacho nacho!", "Full power!"
];
export function pickShout({ trackId = "", setPosition = 0, frequency = 0.35,
  enabled = true, previousShout = null } = {}) {
  if (!enabled || frequency <= 0) return null;
  const roll = (seedHash(`shout:${trackId}#${setPosition}`) % 1000) / 1000;
  if (roll >= Math.min(1, frequency)) return null; // not every transition
  let line = SHOUT_LINES[seedHash(`shout-line:${trackId}#${setPosition}`) % SHOUT_LINES.length];
  if (line === previousShout) line = SHOUT_LINES[(SHOUT_LINES.indexOf(line) + 1) % SHOUT_LINES.length];
  return line;
}

// Mashup layering is only attempted when it can sound musical:
// BPM within ±6 (or unknown on YouTube) and keys compatible/unknown.
export function mashupEligible(current, next, { enabled = true } = {}) {
  if (!enabled || !next) return { ok: false, reason: "mashup off" };
  if (current?.bpm && next?.bpm && Math.abs(current.bpm - next.bpm) > 6)
    return { ok: false, reason: `BPM gap ${Math.abs(current.bpm - next.bpm)} too wide for a mashup layer` };
  if (current?.key && next?.key && keyCompatibility(current.key, next.key) === 0
      && current.key !== next.key)
    return { ok: false, reason: `keys ${current.key} / ${next.key} clash — clean blend instead` };
  return { ok: true, reason: current?.key && next?.key
    ? `keys compatible (${current.key} → ${next.key}) — layering the hook over the beat`
    : "layering the incoming hook over the outgoing beat" };
}
export function harmonicLabel(current, next) {
  if (!current?.key || !next?.key) return null;
  if (current.key === next.key) return `same key ${next.key} ✓`;
  const c = keyCompatibility(current.key, next.key);
  return c > 0 ? `Camelot match ${current.key} → ${next.key} ✓` : `key clash ${current.key} → ${next.key}`;
}

// Loop-roll plan: shrinking loops (bars) building tension, then release.
export function loopRollPlan({ bpm = 124, enabled = true } = {}) {
  if (!enabled) return null;
  const bar = bpm ? 240 / bpm : 1.94; // seconds per 4-beat bar
  const loops = [2, 1, 0.5, 0.25].map(bars => ({ bars, seconds: +(bars * bar).toFixed(2) }));
  return { loops, totalSeconds: +loops.reduce((a, l) => a + l.seconds, 0).toFixed(2),
    reason: "AI: loop roll — tightening the loop, tension up… release!" };
}

// Where a request slots into the queue: cold crowd = right away
// (anthem rescue), hot crowd = after the current peak (2-3 tracks),
// warm = next-but-one. Returns insert index into upcoming queue.
export function requestSlotIndex({ heat = 55, queueLength = 0 } = {}) {
  const s = crowdState(heat);
  const idx = s === "cold" ? 0 : s === "hot" ? 2 : 1;
  return Math.min(idx, queueLength);
}
export function requestReason(heat = 55) {
  const s = crowdState(heat);
  return s === "cold" ? "AI: request queued — crowd needs it now, playing it next."
    : s === "hot" ? "AI: request queued — dropping it right after this peak."
    : "AI: request queued at the right energy moment.";
}

// Slow romantic handling across both modes.
export function isRomantic({ mood = null, brief = null, mode = null } = {}) {
  return mood === "Romantic" || brief?.occasion?.id === "romantic"
    || brief?.moodHint === "Romantic"
    || /romantic|slow songs|purane gaane|date night/i.test(brief?.raw || "");
}
export function romanticTransition({ baseSeconds = 8 } = {}) {
  return { seconds: Math.min(16, Math.max(10, baseSeconds + 4)),
    effect: "duck", aggressive: false, shouts: false, mashup: false, loopRoll: false,
    reasoning: "AI: slow romantic — long gentle crossfade, soft duck only, no shouts." };
}
