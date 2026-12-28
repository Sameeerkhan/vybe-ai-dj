// DJ cue points for incoming tracks.
//
// A real DJ doesn't drop the next song from 0:00 — they cue it at the
// hook/drop so it lands on energy, matching the outgoing track. This
// module estimates that cue point from track structure heuristics:
// typical intro length by genre, duration scaling, mood/mode patience,
// and phrase alignment from BPM. Honest scope: this is an ESTIMATE from
// structure/metadata — there is no true drop detection in the incoming
// track before it plays (we can't hear it yet), so the cue lands near
// where the first hook/drop usually is, not provably on it.
import { alignToPhrase, seedHash } from "./aiDj.js";

export const CUE_STRATEGIES = ["first-hook", "second-drop", "intro-build", "gentle-start"];
export const CUE_STRATEGY_LABELS = {
  "first-hook": "first hook",
  "second-drop": "second drop",
  "intro-build": "intro build",
  "gentle-start": "gentle start",
  "full-start": "from the top"
};

// Base cue targets (seconds into the track) per strategy, before
// genre/duration scaling. Party Bollywood/Punjabi remixes: intro
// ~8-16 bars, first hook/drop usually lands 0:30-0:60.
const BASE_CUE = { "first-hook": 42, "second-drop": 92, "intro-build": 16, "gentle-start": 8 };

// How long the intro usually runs before the first hook, by genre family.
// EDM/festival builds longer; hip-hop hooks come fast; progressive/
// melodic intros are long but a DJ cues into the lift, not the very top.
function genreCueShift(track) {
  const hay = `${track?.genre || ""} ${track?.sourceQuery || ""} ${track?.title || ""}`.toLowerCase();
  if (/bollywood|hindi|desi|punjabi|bhangra|sufi|mashup/.test(hay)) return -4; // hook comes early
  if (/hip.?hop|rap|r&b|rnb/.test(hay)) return -12;
  if (/edm|festival|big room|trance/.test(hay)) return 14; // longer build to the drop
  if (/progressive|melodic|deep house|tech house/.test(hay)) return 18;
  if (/house|dance|pop|commercial|afro/.test(hay)) return 4;
  return 0;
}

const CUE_WEIGHTS = {
  Party:    { "first-hook": 46, "second-drop": 18, "intro-build": 26, "gentle-start": 10 },
  Festival: { "first-hook": 42, "second-drop": 24, "intro-build": 28, "gentle-start": 6 },
  Chill:    { "first-hook": 18, "second-drop": 8,  "intro-build": 34, "gentle-start": 40 }
};

// Pick this transition's cue strategy: seeded by track + set position
// (stable, no jitter), weighted by mode/mood/brief, never the same as
// the previous transition when avoidable — a DJ varies the move.
export function chooseCueStrategy({ trackId = "", setPosition = 0, mode = "Party", mood = null,
  brief = null, previousCueStrategy = null } = {}) {
  const weights = { ...(CUE_WEIGHTS[mode] ?? CUE_WEIGHTS.Party) };
  if (mood === "Romantic" || mood === "Nostalgic") { weights["gentle-start"] += 26; weights["intro-build"] += 12; weights["second-drop"] = Math.max(2, weights["second-drop"] - 12); }
  if (mood === "High energy") { weights["first-hook"] += 12; weights["second-drop"] += 8; weights["gentle-start"] = Math.max(2, weights["gentle-start"] - 8); }
  if (mood === "Feel-good wedding") { weights["first-hook"] += 10; weights["intro-build"] += 6; }
  if (brief?.patience === "patient") { weights["gentle-start"] += 18; weights["intro-build"] += 14; weights["second-drop"] = Math.max(2, weights["second-drop"] - 10); }
  if (brief?.patience === "snappy") { weights["first-hook"] += 14; weights["second-drop"] += 10; weights["gentle-start"] = Math.max(2, weights["gentle-start"] - 8); }
  if (previousCueStrategy && CUE_STRATEGIES.includes(previousCueStrategy)) weights[previousCueStrategy] = 0;
  const total = CUE_STRATEGIES.reduce((a, k) => a + weights[k], 0);
  let roll = (seedHash(`cue:${trackId}#${setPosition}`) % 10000) / 10000 * total;
  for (const k of CUE_STRATEGIES) { if (roll < weights[k]) return k; roll -= weights[k]; }
  return "first-hook";
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const CUE_LINES = {
  "first-hook": [
    "cueing the next track at its hook ({t}) so it lands on energy, not from zero",
    "dropping the next one straight at the chorus ({t}) — no cold intro",
    "next track cued at the drop ({t}), matching this energy"
  ],
  "second-drop": [
    "cueing deep into the next track ({t}) — straight to the second drop",
    "skipping the intro entirely, next one lands at {t} on full energy",
    "next anthem from its big moment ({t}), crowd won't feel a dip"
  ],
  "intro-build": [
    "cueing the next track at its build ({t}) so the drop reveals itself",
    "letting the next intro breathe a little ({t}) — build, then payoff",
    "next track from the riser ({t}), tension up, drop coming"
  ],
  "gentle-start": [
    "easing the next track in gently from {t} — soft landing",
    "next one from near the top ({t}), keeping the mood intact",
    "gentle cue at {t} so the vibe doesn't break"
  ],
  "full-start": ["next track from the very top, full song as chosen"]
};

// Estimate where to cue the incoming track.
// Returns { seconds, strategy, label, reasoning }.
// Full Songs mode always cues 0:00 — that's the point of that mode.
export function cuePoint({ track = null, mixMode = "smart", mode = "Party", mood = null,
  brief = null, setPosition = 0, previousCueStrategy = null, strategy = null } = {}) {
  if (mixMode === "full") {
    return { seconds: 0, strategy: "full-start", label: CUE_STRATEGY_LABELS["full-start"],
      reasoning: `AI: ${CUE_LINES["full-start"][0]}` };
  }
  const strat = CUE_STRATEGIES.includes(strategy) ? strategy
    : chooseCueStrategy({ trackId: track?.id || "", setPosition, mode, mood, brief, previousCueStrategy });
  const duration = Number.isFinite(track?.duration) && track.duration > 0 ? track.duration : null;
  let target = BASE_CUE[strat] + genreCueShift(track);
  if (mode === "Chill" || mood === "Romantic" || mood === "Nostalgic") target = Math.min(target, strat === "second-drop" ? 55 : 24);
  if (brief?.patience === "patient") target = Math.min(target, 28);
  if (brief?.patience === "snappy" && strat !== "gentle-start") target += 4;
  // Duration scaling: short tracks cue earlier (there's less intro to
  // skip and less song left to enjoy); never cue so deep that the
  // track is nearly over — leave room to play + mix out.
  if (duration) {
    if (duration < 120) target = Math.min(target, Math.max(8, duration * 0.22));
    else if (duration < 180) target = Math.min(target, duration * 0.3);
    target = Math.min(target, Math.max(0, duration - 55));
  }
  target = Math.max(0, target);
  // Phrase-align (4-bar / 16-beat) so the cue lands on a phrase
  // boundary, nearest to the estimate; without BPM keep raw seconds.
  let seconds = target;
  if (track?.bpm && target > 0) {
    const down = alignToPhrase(target, track.bpm, 16, "down");
    const up = alignToPhrase(target, track.bpm, 16, "up");
    seconds = (target - down) <= (up - target) ? down : up;
    if (duration) seconds = Math.min(seconds, Math.max(0, duration - 45));
  }
  seconds = Math.round(seconds * 10) / 10;
  const pool = CUE_LINES[strat];
  const line = pool[seedHash(`cue-line:${track?.id || ""}#${setPosition}#${strat}`) % pool.length]
    .replace("{t}", fmt(seconds));
  return { seconds, strategy: strat, label: CUE_STRATEGY_LABELS[strat], reasoning: `AI: ${line}` };
}

// Played time vs track position, once a track was cued mid-song.
// Mix decisions run on PLAYED time (how long the crowd has heard this
// track); the outro/remaining maths runs on absolute position.
export function playedElapsed(position = 0, cueOffset = 0) {
  return Math.max(0, (position || 0) - (cueOffset || 0));
}
export function effectiveDuration(duration = 0, cueOffset = 0) {
  return Number.isFinite(duration) && duration > 0 ? Math.max(0, duration - (cueOffset || 0)) : duration;
}
