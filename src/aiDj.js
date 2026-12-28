// VYBE AI DJ brain: heuristic mixing intelligence.
// Reads crowd mode + mood + genre/language, picks the next track, decides
// crossfade timing/duration and tempo sync, and explains its reasoning.
// Smart Mix is crowd-first (DJ Chetas-inspired) but VARIED like a real DJ:
// it does not hold for the hook landing every track. Per track it picks a
// strategy — hook payoff, pre-hook twist, early-chorus switch, or ride the
// second drop — seeded by track + set position, never repeating the last
// track's strategy when avoidable, with rotated reasoning lines.
// Honest scope: energy-history inference + metadata, approximate tempo
// matching (±6% playback rate) — no true hook/lyrics/drop detection.
import { tempoRatio } from "./audioAnalysis.js";
import { keyCompatibility } from "./setSequencer.js";
import { briefArcBpm, briefTrackScore, passesBrief } from "./brief.js";

const ENERGY_TARGET = { Chill: 105, Party: 124, Festival: 132 };
const MOOD_BPM_BONUS = {
  "High energy": 6, "Dark & driving": 4, "Feel-good": 2,
  "Feel-good wedding": 2, "Romantic": -10, "Nostalgic": -4
};

export function targetBpm({ mode = "Party", mood, progress = 0, brief = null } = {}) {
  const base = (ENERGY_TARGET[mode] ?? 124) + (MOOD_BPM_BONUS[mood] ?? 0);
  // A brief energy arc / explicit BPM overrides the default arc.
  if (brief?.arc || brief?.targetBpm) return briefArcBpm(brief, progress, base);
  // Energy arc: start a little under target, peak mid-late set.
  const arc = progress < 0.2 ? -6 : progress > 0.8 ? -2 : 4;
  return base + arc;
}

// Score a candidate as the next track after `current`.
const GENRE_FAMILIES = [
  ["bollywood","hindi","desi","punjabi","bhangra","sufi"],
  ["house","deep house","tech house","progressive","edm","trance","dance"],
  ["hip-hop","hip hop","rap","r&b","rnb"],
  ["pop","commercial","international"],
  ["afrobeat","afro","amapiano"]
];
export function genreFamily(track) {
  const hay = `${track?.genre || ""} ${track?.sourceQuery || ""} ${track?.title || ""}`.toLowerCase();
  const i = GENRE_FAMILIES.findIndex(fam => fam.some(w => hay.includes(w)));
  return i >= 0 ? i : null;
}
// Recognisable/nostalgia signal from metadata only (no lyrics/hook detection):
// mashup/remix/retro keywords or a well-played track people likely know.
export function recognisableScore(track) {
  const hay = `${track?.title || ""} ${track?.sourceQuery || ""}`.toLowerCase();
  let v = 0;
  if (/mashup|remix|retro|classic|old|nostalg|throwback|90s|2000s/.test(hay)) v += 1.5;
  if ((track?.playCount || 0) > 5000) v += 1;
  return v;
}
export function trackEnergyLevel(track, mode = "Party") {
  if (!track?.bpm) return 0.5;
  return Math.max(0, Math.min(1, (track.bpm - 90) / 50));
}

export function scoreCandidate(candidate, current, context = {}) {
  const { mode = "Party", mood, genres = [], langs = [], playedIds = [], recentArtists = [], progress = 0,
          mixMode = "smart", previousWasLowEnergy = false, lastWasRecognisable = false, brief = null } = context;
  if (playedIds.includes(candidate.id)) return -Infinity; // no repeats
  if (brief && !passesBrief(candidate, brief)) return -Infinity; // explicit brief exclusion / only-X
  let score = (candidate.fit || 0) + briefTrackScore(candidate, brief);
  const target = targetBpm({ mode, mood, progress, brief });
  if (candidate.bpm) score -= Math.abs(candidate.bpm - target) * 0.25; // energy progression
  if (current?.bpm && candidate.bpm) {
    const gap = Math.abs(candidate.bpm - current.bpm);
    // Vibe continuity: Chetas-style seamless step — reward ±4 BPM, punish jumps.
    score += gap <= 4 ? 3 : -gap * (mixMode === "smart" ? 0.55 : 0.35);
  }
  if (current?.key && candidate.key) {
    // Harmonic mixing is a hard-ish factor: same/Camelot keys win,
    // known clashes are punished so they only win on huge other merits.
    if (candidate.key === current.key) score += 6;
    else if (keyCompatibility(current.key, candidate.key) > 0) score += 4.5;
    else score -= 5;
  }
  // Crowd feedback: hot crowd -> bigger/recognisable next; cold -> anthem rescue.
  if (context.crowdHeat !== undefined && context.crowdHeat !== null) {
    const heat = context.crowdHeat;
    if (heat >= 72) score += recognisableScore(candidate) * 1.6 + trackEnergyLevel(candidate, mode) * 3;
    else if (heat <= 38) score += recognisableScore(candidate) * 2.4 + trackEnergyLevel(candidate, mode) * 5;
  }
  const hay = `${candidate.title} ${candidate.genre} ${candidate.sourceQuery || ""}`.toLowerCase();
  genres.forEach(g => { if (hay.includes(g.toLowerCase().split(" ")[0])) score += 2; });
  if (langs.includes(candidate.language)) score += 2;
  if (current?.language && candidate.language === current.language) score += 2; // same-language vibe
  const famC = genreFamily(current), famN = genreFamily(candidate);
  if (famC !== null && famC === famN) score += 2; // same genre family
  // Crowd energy: never two low-energy tracks in a row; after a dip, lift.
  const energy = trackEnergyLevel(candidate, mode);
  if (previousWasLowEnergy) score += energy > 0.55 ? 4 : -5;
  // Alternate nostalgia/recognisable hook with fresh energy.
  const rec = recognisableScore(candidate);
  score += lastWasRecognisable ? (rec > 0 ? -1 : 1.5) : rec;
  if (recentArtists.includes(candidate.artist)) score -= 6; // artist spacing / variety
  if (candidate.duration > 900) score -= 5;
  return score;
}

export function pickNextTrack(candidates, current, context = {}) {
  const scored = candidates
    .map(t => ({ track: t, score: scoreCandidate(t, current, context) }))
    .filter(x => x.score > -Infinity)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return null;
  const { track } = scored[0];
  return { track, reasoning: explainPick(track, current, context) };
}

export function explainPick(next, current, context = {}) {
  const target = targetBpm(context);
  const bits = [];
  if (current?.bpm && next.bpm) {
    bits.push(next.bpm > current.bpm + 3 ? `raising energy ${current.bpm}→${next.bpm} BPM`
      : next.bpm < current.bpm - 3 ? `easing energy ${current.bpm}→${next.bpm} BPM`
      : `matching ${current.bpm}→${next.bpm} BPM`);
  } else if (next.bpm) bits.push(`targeting ~${target} BPM for ${context.mode || "Party"} mode`);
  if (current?.key && next.key === current.key) bits.push(`same key ${next.key} ✓ harmonic match`);
  else if (current?.key && next.key && keyCompatibility(current.key, next.key) > 0) bits.push(`Camelot match ${current.key} → ${next.key} ✓`);
  if (context.crowdHeat >= 72) bits.push("crowd hot 🔥, going bigger");
  else if (context.crowdHeat !== undefined && context.crowdHeat !== null && context.crowdHeat <= 38) bits.push("crowd cooling 😐, anthem rescue");
  if (current?.language && next.language === current.language) bits.push(`same ${next.language} vibe`);
  if (recognisableScore(next) > 0 && !context.lastWasRecognisable) bits.push("recognisable hook for the crowd");
  if (context.mood) bits.push(`${context.mood.toLowerCase()} mood`);
  if (context.brief?.summary) bits.push(`your brief (${context.brief.summary})`);
  return `AI: ${bits.join(", ") || "best fit for your selection"} — next: ${next.title}`;
}

// Decide crossfade: bigger BPM gap = shorter, earlier blend is risky, so
// use a longer fade for close tempos (smooth) and shorter for big jumps.
export function planCrossfade(current, next, { baseSeconds = 8, mode = "Party" } = {}) {
  const gap = current?.bpm && next?.bpm ? Math.abs(current.bpm - next.bpm) : 8;
  let seconds = gap <= 3 ? baseSeconds + 4 : gap <= 8 ? baseSeconds : Math.max(3, baseSeconds - 3);
  if (mode === "Chill") seconds += 3;
  if (mode === "Festival") seconds = Math.max(3, seconds - 2);
  seconds = Math.min(16, Math.max(2, seconds));
  const rate = tempoRatio(current?.bpm, next?.bpm); // beatmatch within ±6%
  return {
    seconds,
    playbackRate: rate,
    reasoning: `AI: crossfading over ${seconds}s${gap ? ` (${gap} BPM gap)` : ""}${rate !== 1 ? `, tempo-syncing next deck to ${(rate * 100).toFixed(1)}%` : ""}`
  };
}

// --- Fast mixing -------------------------------------------------------
// Party/Festival default to fast mixing; Chill defaults to full songs.
export function defaultFastMix(mode = "Party") {
  return mode === "Party" || mode === "Festival";
}

// Musical mix point: first phrase boundary (default 32 beats = 8 bars)
// at or after the minimum play time, so transitions land on the phrase
// instead of mid-bar. Without BPM, fall back to the raw seconds.
export function fastMixPoint({ bpm, minSeconds = 45, phraseBeats = 32 } = {}) {
  const min = Math.min(90, Math.max(20, minSeconds || 45));
  if (!bpm || bpm <= 0) return { seconds: min, bars: null, beats: null };
  const phraseSeconds = (60 / bpm) * phraseBeats;
  const phrases = Math.max(1, Math.ceil(min / phraseSeconds));
  const beats = phrases * phraseBeats;
  return { seconds: beats * 60 / bpm, bars: beats / 4, beats };
}

// Decide whether the AI should mix out now.
export function shouldFastMix({ elapsed = 0, duration = 0, bpm, fastMix = true, mixAfterSeconds = 45, crossfadeSeconds = 8 } = {}) {
  if (!fastMix) return { due: false, mixAt: null, barsPlayed: null };
  const point = fastMixPoint({ bpm, minSeconds: mixAfterSeconds });
  // If the track ends before/around the mix point, let the normal
  // end-of-track crossfade handle it instead of cutting early.
  if (duration && duration - point.seconds < crossfadeSeconds + 2) {
    return { due: false, mixAt: point.seconds, barsPlayed: point.bars, tooShort: true };
  }
  return { due: elapsed >= point.seconds, mixAt: point.seconds, barsPlayed: point.bars };
}

// Fast transition plan: tighter crossfade + echo-out + filter sweep on
// the outgoing deck, tempo sync as usual.
export function planFastTransition(current, next, { baseSeconds = 8, mode = "Party", barsPlayed = null } = {}) {
  const plan = planCrossfade(current, next, { baseSeconds: Math.min(baseSeconds, 6), mode });
  const seconds = Math.min(8, Math.max(3, plan.seconds - 2));
  const bars = barsPlayed ? `${barsPlayed} bars played, ` : "";
  return {
    ...plan,
    seconds,
    echoOut: true,
    filterSweep: true,
    reasoning: `AI: fast mix — ${bars}echoing out + filter sweep, crossfading ${seconds}s${next?.bpm ? `, next track ${next.bpm} BPM` : ""}${plan.playbackRate !== 1 ? `, tempo-sync ${(plan.playbackRate * 100).toFixed(1)}%` : ""}`
  };
}

// --- Mix modes: Smart (default) / Quick (optional) / Full songs ---------
// Smart mixes like a DJ, not a timer: it lets the track breathe, holds
// while the drop/peak energy is high, mixes at a phrase boundary once
// energy dips after the peak, and always leaves before the outro tail.
// Signals: duration/BPM structure + live analyser energy samples
// ({t: elapsedSeconds, level: 0..1}) when the app supplies them. Without
// energy samples it falls back to a structural target point. This is a
// heuristic — no true drop/downbeat detection.
export const MIX_MODES = ["smart", "quick", "full"];
export function defaultMixMode() { return "smart"; }
export function normalizeMixMode(m) { return MIX_MODES.includes(m) ? m : "smart"; }

// Hook-first parameters (seconds): play through the recognisable
// hook/chorus + drop payoff, then mix on the phrase after it. Party/
// Festival land ~60-100s in; Chill/romantic let it breathe longer.
// NOT a fixed timer: live energy phases move the actual mix point.
const SMART_PARAMS = {
  Chill:    { earliest: 90, target: 120, latest: 150, rescueAfter: 55 },
  Party:    { earliest: 55, target: 80,  latest: 105, rescueAfter: 40 },
  Festival: { earliest: 50, target: 70,  latest: 95,  rescueAfter: 35 }
};

export function phraseSeconds(bpm, phraseBeats = 32) {
  return bpm && bpm > 0 ? (60 / bpm) * phraseBeats : null;
}
export function alignToPhrase(seconds, bpm, phraseBeats = 32, dir = "up") {
  const p = phraseSeconds(bpm, phraseBeats);
  if (!p) return seconds;
  const n = dir === "down" ? Math.floor(seconds / p + 1e-9) : Math.ceil(seconds / p - 1e-9);
  return Math.max(dir === "down" ? 0 : p, n * p);
}

// Summarise analyser energy samples into peak vs recent level.
export function summarizeEnergy(samples = [], elapsed = 0) {
  const clean = (samples || []).filter(s => s && Number.isFinite(s.t) && Number.isFinite(s.level) && s.t <= elapsed + 1);
  if (clean.length < 8) return null;
  const recent = clean.filter(s => s.t >= elapsed - 6);
  const earlier = clean.filter(s => s.t < elapsed - 6);
  if (recent.length < 3 || earlier.length < 5) return null;
  const avg = arr => arr.reduce((a, s) => a + s.level, 0) / arr.length;
  let peak = 0, peakAt = null;
  for (const s of earlier) {
    const win = earlier.filter(x => x.t >= s.t && x.t < s.t + 6);
    if (win.length >= 3) { const a = avg(win); if (a > peak) { peak = a; peakAt = s.t; } }
  }
  if (!peak) return null;
  const recentAvg = avg(recent);
  return { peak, peakAt, recent: recentAvg, ratio: recentAvg / peak, samples: clean.length };
}

// Richer phase reading, like a DJ watching the floor: build (rising),
// peak/drop (sustained high), dip (fell after peak), breakdown (low),
// second build (rising again after a dip), flat (never lifted).
// Inference from loudness history only — no true hook/drop detection.
export function analyzeEnergy(samples = [], elapsed = 0) {
  const base = summarizeEnergy(samples, elapsed);
  if (!base) return null;
  const clean = (samples || []).filter(s => s && Number.isFinite(s.t) && Number.isFinite(s.level) && s.t <= elapsed + 1)
    .sort((a, b) => a.t - b.t);
  const avg = arr => arr.length ? arr.reduce((a, s) => a + s.level, 0) / arr.length : 0;
  const win = (from, to) => avg(clean.filter(s => s.t >= from && s.t < to));
  const recent = base.recent;
  const prior = win(elapsed - 18, elapsed - 6);          // 12s before recent window
  const mid = win(elapsed - 30, elapsed - 18);
  const maxLevel = Math.max(...clean.map(s => s.level));
  const trend = prior > 0.02 ? recent / prior : 1;
  // Was there a dip after the peak, before now?
  let dipped = false;
  if (base.peakAt !== null) {
    for (let t = base.peakAt + 6; t < elapsed - 6; t += 3) {
      if (win(t, t + 6) <= base.peak * 0.62 && base.peak > 0.18) { dipped = true; break; }
    }
  }
  const flat = elapsed >= 35 && base.peak < 0.22 && maxLevel < 0.3;
  const rising = trend >= 1.18 && recent > 0.15;
  const secondBuild = dipped && rising && recent >= base.peak * 0.55;
  const peakNow = base.ratio >= 0.8 && base.peak > 0.35;
  const dipNow = base.ratio <= 0.62 && base.peak > 0.18 && !rising;
  const breakdown = recent < 0.16 && base.peak > 0.3;
  const phase = flat ? "flat" : secondBuild ? "second-build" : peakNow ? "peak"
    : dipNow || breakdown ? "dip" : rising ? "build" : "riding";
  return { ...base, prior, mid, trend, maxLevel, flat, rising, dipped, secondBuild, phase };
}


// --- Smart strategy variety ---------------------------------------------
// A real DJ doesn't do the same move every song. Each track gets one
// strategy, seeded by track id + set position (stable within the track,
// no per-tick jitter), weighted by energy mode/mood, and never the same
// as the previous track's strategy when avoidable.
export const SMART_STRATEGIES = ["hook-payoff", "pre-hook-twist", "early-chorus", "ride-second-drop"];
export const SMART_STRATEGY_LABELS = {
  "hook-payoff": "hook payoff",
  "pre-hook-twist": "pre-hook twist",
  "early-chorus": "early chorus switch",
  "ride-second-drop": "ride the second drop"
};
// Window shifts (seconds) vs the base hook window, per strategy.
const STRATEGY_SHIFTS = {
  "hook-payoff":      { earliest: 0,   target: 0,   latest: 0 },
  "pre-hook-twist":   { earliest: -20, target: -26, latest: -20 },
  "early-chorus":     { earliest: -12, target: -16, latest: -8 },
  "ride-second-drop": { earliest: 12,  target: 28,  latest: 34 }
};
const STRATEGY_WEIGHTS = {
  Party:    { "hook-payoff": 34, "pre-hook-twist": 24, "early-chorus": 26, "ride-second-drop": 16 },
  Festival: { "hook-payoff": 24, "pre-hook-twist": 30, "early-chorus": 26, "ride-second-drop": 20 },
  Chill:    { "hook-payoff": 42, "pre-hook-twist": 10, "early-chorus": 16, "ride-second-drop": 32 }
};
// Small stable hash (FNV-1a) so seeds are deterministic across ticks/runs.
export function seedHash(str = "") {
  let h = 0x811c9dc5;
  for (let i = 0; i < String(str).length; i++) { h ^= String(str).charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export function chooseSmartStrategy({ trackId = "", setPosition = 0, mode = "Party", mood = null, previousStrategy = null } = {}) {
  const weights = { ...(STRATEGY_WEIGHTS[mode] ?? STRATEGY_WEIGHTS.Party) };
  if (mood === "Romantic" || mood === "Nostalgic") { weights["hook-payoff"] += 14; weights["ride-second-drop"] += 10; weights["pre-hook-twist"] = Math.max(2, weights["pre-hook-twist"] - 12); }
  if (mood === "High energy") { weights["pre-hook-twist"] += 10; weights["early-chorus"] += 8; weights["ride-second-drop"] = Math.max(2, weights["ride-second-drop"] - 8); }
  if (mood === "Feel-good wedding") { weights["hook-payoff"] += 8; weights["early-chorus"] += 6; }
  // No two consecutive tracks with the same move, if avoidable.
  if (previousStrategy && SMART_STRATEGIES.includes(previousStrategy)) weights[previousStrategy] = 0;
  const total = SMART_STRATEGIES.reduce((a, k) => a + weights[k], 0);
  let roll = (seedHash(`${trackId}#${setPosition}`) % 10000) / 10000 * total;
  for (const k of SMART_STRATEGIES) { if (roll < weights[k]) return k; roll -= weights[k]; }
  return "hook-payoff";
}
// Rotated DJ-language reasoning: pool per phase/strategy, picked by the
// same stable seed (+ a salt per line type) so lines vary track to track
// but never flicker within a track.
const SMART_LINES = {
  build: [
    "AI: build rising, drop coming — holding, let the hook land…",
    "AI: tension climbing — not cutting this build, payoff first…",
    "AI: riser going up, floor knows what's coming — holding…",
    "AI: let it climb — mixing now would waste the drop…"
  ],
  peak: [
    "AI: hook landing, crowd peak — holding, let them enjoy it…",
    "AI: chorus hitting, hands up — riding this moment a bit longer…",
    "AI: this is the part they sing — not touching it yet…",
    "AI: drop delivered, floor bouncing — enjoying it before the switch…",
    "AI: peak energy — giving the hook its full moment…"
  ],
  peakGrace: [
    "AI: crowd still singing the hook — one more phrase, then we twist…",
    "AI: they want one more round of this chorus — then we move…",
    "AI: last singalong phrase, next anthem already cued…"
  ],
  breakdown: [
    "AI: breakdown before the hook — waiting for the payoff…",
    "AI: quiet patch — the drop should answer this, holding…",
    "AI: stripped back for a second — patience, payoff coming…"
  ],
  building: [
    "AI: reading the vibe — waiting for the hook to land…",
    "AI: settling into this one, watching where it lifts…",
    "AI: verse doing its work — chorus will tell me when…",
    "AI: feeling the room out before I make a move…"
  ],
  riding: [
    "AI: riding the vibe — mix right after the payoff…",
    "AI: groove's locked in — switch comes after this section…",
    "AI: letting it breathe, next move already planned…"
  ],
  structure: [
    "AI: reading the vibe — hook first, then the twist…",
    "AI: timing the switch to the song's shape…",
    "AI: watching the structure, mix lands in between…"
  ],
  secondBuild: [
    "AI: second build rising — holding through it, crowd's going up again…",
    "AI: another lift coming — this one's got a second wind…",
    "AI: rebuild in progress — drop number two gets its moment…"
  ],
  dip: [
    "AI: hook done, energy easing — mixing into the next anthem",
    "AI: payoff delivered, easing off — perfect exit, next one in",
    "AI: chorus had its moment — sliding into the next track",
    "AI: energy settling after the peak — time for a fresh hook"
  ],
  payoff: [
    "AI: hook done, peak delivered — twisting into the next anthem",
    "AI: chorus sung, drop spent — switching before it gets stale",
    "AI: that hook earned its applause — next anthem time"
  ],
  structural: [
    "AI: hook's had its moment — mixing in between, next anthem",
    "AI: right spot in the song to switch — next one coming in",
    "AI: section complete — handing over to the next track"
  ],
  rescue: [
    "AI: floor cooling, this one's not landing — switching early into the next anthem",
    "AI: not connecting with the floor — rescuing it with the next track",
    "AI: energy's flat — cutting losses, fresh anthem in"
  ],
  rescueSoon: [
    "AI: floor cooling — switching early at the next phrase",
    "AI: this one's drifting — early switch coming at the phrase"
  ],
  preHookHold: [
    "AI: teasing this one — mixing just before the hook, next track surprises…",
    "AI: building the tease — the switch lands before the obvious drop…",
    "AI: not giving them the expected hook — twist incoming…"
  ],
  preHookMix: [
    "AI: pre-hook twist — cutting before the obvious drop, next hook surprises",
    "AI: tease complete — switching right before the hook lands",
    "AI: fake-out move — next track's hook hits instead"
  ],
  earlyChorusHold: [
    "AI: first chorus is the moment — quick switch right after it…",
    "AI: keeping it snappy — one chorus, then we move…",
    "AI: pacey set tonight — chorus, then next anthem…"
  ],
  earlyChorusMix: [
    "AI: first chorus delivered — quick switch, keeping the pace up",
    "AI: chorus done, no dragging — next anthem straight in",
    "AI: snappy move — one hook, then we roll on"
  ],
  rideHold: [
    "AI: this one's got more in it — riding towards the second drop…",
    "AI: not done with this track yet — second payoff coming…",
    "AI: letting it run longer, the crowd's locked in…"
  ],
  rideMix: [
    "AI: second drop delivered — now we twist into the next anthem",
    "AI: rode it to the second payoff — perfect time to switch",
    "AI: double-drop done — handing over while it's still hot"
  ]
};
export function smartLine(kind, seed = 0) {
  const pool = SMART_LINES[kind] || SMART_LINES.building;
  return pool[(seedHash(`${kind}:${seed}`)) % pool.length];
}

// Ultra-smart (Chetas-style) decision: hook first, crowd always.
// Returns due/state/reason/estimated mix point + hook window landmarks.
export function smartMixDecision({
  elapsed = 0, duration = 0, bpm = null, mode = "Party", mood = null,
  crossfadeSeconds = 8, energySamples = [], nextBpm = null,
  trackId = "", setPosition = 0, previousStrategy = null, strategy = null,
  brief = null, crowdHeat = null
} = {}) {
  const p = { ...(SMART_PARAMS[mode] ?? SMART_PARAMS.Party) };
  if (crowdHeat !== null && crowdHeat !== undefined) { const sh = crowdHeat>=72?{e:14,t:18,l:22,r:16}:crowdHeat<=38?{e:-18,t:-22,l:-18,r:-14}:{e:0,t:0,l:0,r:0}; p.earliest+=sh.e; p.target+=sh.t; p.latest+=sh.l; p.rescueAfter+=sh.r; }
  // Brief patience: "starts slow / chill / romantic" lets tracks breathe;
  // "full power / fast" keeps moves snappy.
  if (brief?.patience === "patient") { p.earliest += 18; p.target += 24; p.latest += 30; p.rescueAfter += 12; }
  if (brief?.patience === "snappy") { p.earliest = Math.max(35, p.earliest - 12); p.target = Math.max(48, p.target - 16); p.latest = Math.max(62, p.latest - 18); p.rescueAfter = Math.max(25, p.rescueAfter - 8); }
  if (mood === "Romantic" || mood === "Nostalgic") { p.earliest += 20; p.target += 25; p.latest += 30; p.rescueAfter += 15; }
  if (mood === "Feel-good wedding") { p.earliest += 5; p.target += 10; p.latest += 10; }
  if (mood === "High energy") { p.earliest -= 5; p.target -= 5; }
  const dur = Number.isFinite(duration) && duration > 0 ? duration : null;
  const barsPlayed = bpm ? Math.floor(elapsed * bpm / 60 / 4) : null;
  const bpmBit = nextBpm && bpm ? `, ${bpm}→${nextBpm} BPM` : "";
  // This track's move: stable seed, varied track to track, no repeat of
  // the previous track's strategy. Explicit `strategy` overrides (tests/UI).
  const strat = SMART_STRATEGIES.includes(strategy) ? strategy
    : chooseSmartStrategy({ trackId, setPosition, mode, mood, previousStrategy });
  const seed = seedHash(`${trackId}#${setPosition}#${strat}`);
  const line = (kind) => smartLine(kind, seed);
  const shift = STRATEGY_SHIFTS[strat];
  // Seeded ±1 phrase wobble so even same-strategy tracks don't mix at the
  // identical structural point.
  const wobble = ((seedHash(`${trackId}#${setPosition}`) % 3) - 1) * 4; // same for every strategy, so shifts stay distinct

  // Strategy window, scaled down for short tracks so we still mix in between.
  let earliest = p.earliest + shift.earliest;
  let target = p.target + shift.target + wobble;
  let latest = p.latest + shift.latest + wobble;
  if (dur && dur < 180) {
    earliest = Math.min(earliest, Math.max(35, dur * 0.35));
    target = Math.min(target, Math.max(earliest + 10, dur * 0.5));
    latest = Math.min(latest, Math.max(target + 10, dur * 0.68));
  }
  earliest = Math.max(30, alignToPhrase(earliest, bpm));
  target = Math.max(earliest, alignToPhrase(target, bpm, 16)); // 4-bar granularity keeps strategies distinct
  latest = Math.max(target, alignToPhrase(latest, bpm, 16));
  // Hard cap: one extra phrase of grace, never into the tail / song end.
  let hardLatest = latest + (phraseSeconds(bpm) || 15);
  if (dur) hardLatest = Math.min(hardLatest, Math.max(latest, dur - crossfadeSeconds - 6));
  const energy = analyzeEnergy(energySamples, elapsed);
  const phase = energy?.phase || null;
  const base = { earliest, target, latest, hardLatest, barsPlayed, energy, phase,
    strategy: strat, strategyLabel: SMART_STRATEGY_LABELS[strat] };
  const atPhrase = (from) => alignToPhrase(Math.max(from, elapsed), bpm);
  const dueAt = (mixAt, state, reason) => ({
    ...base, due: elapsed >= mixAt - 0.5, mixAt,
    nextMixIn: Math.max(0, Math.ceil(mixAt - elapsed)), state, reason
  });
  const hold = (est, state, reason) => ({
    ...base, due: false, mixAt: est,
    nextMixIn: Math.max(0, Math.ceil(est - elapsed)), state, reason
  });
  const soon = (mixAt) => ` in ${Math.max(1, Math.ceil(mixAt - elapsed))}s`;

  // Floor rescue: track never lifted — save the floor early, any strategy.
  if (phase === "flat" && elapsed >= p.rescueAfter) {
    const mixAt = atPhrase(elapsed);
    return dueAt(mixAt, "rescue", elapsed >= mixAt - 0.5
      ? `${line("rescue")}${bpmBit}`
      : `${line("rescueSoon")}${soon(mixAt)}${bpmBit}`);
  }
  // Before this strategy's window: hold, with strategy-flavoured copy.
  if (elapsed < earliest) {
    if (strat === "pre-hook-twist") return hold(target, "pre-hook", line("preHookHold"));
    if (strat === "early-chorus") return hold(target, "early-chorus", line("earlyChorusHold"));
    if (strat === "ride-second-drop") return hold(target, "ride", line("rideHold"));
    if (phase === "build" || phase === "second-build") return hold(target, "build", line("build"));
    if (phase === "peak") return hold(Math.max(target, elapsed + 20), "peak", line("peak"));
    if (phase === "dip") return hold(earliest, "breakdown", line("breakdown"));
    return hold(target, "building", line("building"));
  }
  // Pre-hook twist: don't wait for the hook landing — cut on the phrase
  // during the build / just before the expected payoff, so the NEXT
  // track's hook is the surprise. Only a true peak already delivered
  // (well past target) converts it to a payoff exit.
  if (strat === "pre-hook-twist") {
    if (phase === "peak" && elapsed < target)
      return hold(target, "pre-hook", line("preHookHold"));
    const mixAt = alignToPhrase(Math.max(elapsed, target), bpm, 16);
    return dueAt(mixAt, "pre-hook-twist", elapsed >= mixAt - 0.5
      ? `${line("preHookMix")}${bpmBit}`
      : `${line("preHookHold").replace(/…$/, "")} — twist${soon(mixAt)}${bpmBit}`);
  }
  // Ride the second drop: hold through dip/second build until the later
  // window; only the hard cap (or a post-target dip) ends it.
  if (strat === "ride-second-drop") {
    if (phase === "second-build" && elapsed < hardLatest)
      return hold(Math.min(hardLatest, elapsed + (phraseSeconds(bpm) || 15)), "second-build", line("secondBuild"));
    if (elapsed < target && phase !== "flat")
      return hold(target, phase === "peak" ? "peak" : "ride",
        phase === "peak" ? line("peak") : line("rideHold"));
    if (phase === "peak" && elapsed < hardLatest)
      return hold(hardLatest, "peak", line("peakGrace"));
    const mixAt = atPhrase(elapsed);
    return dueAt(mixAt, "ride-second-drop", elapsed >= mixAt - 0.5
      ? `${line("rideMix")}${bpmBit}`
      : `${line("rideHold").replace(/…$/, "")} — switch${soon(mixAt)}${bpmBit}`);
  }
  // Early chorus: one chorus, then go — peak gets no long grace.
  if (strat === "early-chorus") {
    if (phase === "build" && elapsed < target)
      return hold(target, "build", line("earlyChorusHold"));
    if (phase === "peak" && elapsed < target)
      return hold(target, "peak", line("peak"));
    const mixAt = alignToPhrase(Math.max(elapsed, Math.min(target, latest)), bpm, 16);
    return dueAt(mixAt, "early-chorus", elapsed >= mixAt - 0.5
      ? `${line("earlyChorusMix")}${bpmBit}`
      : `${line("earlyChorusHold").replace(/…$/, "")} — switch${soon(mixAt)}${bpmBit}`);
  }
  // Hook payoff (classic): hold build/peak, mix after the payoff dip.
  if (phase === "second-build" && elapsed < hardLatest)
    return hold(Math.min(hardLatest, elapsed + (phraseSeconds(bpm) || 15)), "second-build", line("secondBuild"));
  if (phase === "build" && elapsed < latest)
    return hold(latest, "build", line("build"));
  if (phase === "peak") {
    if (elapsed < latest) return hold(latest, "peak", line("peak"));
    if (elapsed < hardLatest) return hold(hardLatest, "peak", line("peakGrace"));
    const mixAt = elapsed; // grace phrase spent — go now, never wait for the end
    return dueAt(mixAt, "hook-payoff", `${line("payoff")}${bpmBit}`);
  }
  if (phase === "dip") {
    const mixAt = alignToPhrase(elapsed, bpm, 16);
    return dueAt(mixAt, "dip", elapsed >= mixAt - 0.5
      ? `${line("dip")}${bpmBit}`
      : `${line("dip")} — mixing at the next phrase${soon(mixAt)}${bpmBit}`);
  }
  // No/flat energy signal: structural point for this strategy.
  if (elapsed >= target) {
    const mixAt = alignToPhrase(elapsed, bpm, 16);
    return dueAt(mixAt, "hook-payoff", elapsed >= mixAt - 0.5
      ? `${line("structural")}${bpmBit}`
      : `${line("structural")} — mixing at the next phrase${soon(mixAt)}${bpmBit}`);
  }
  return hold(target, energy ? "riding" : "structure", line(energy ? "riding" : "structure"));
}

// Smart transition, Chetas style: punchy short blend when energy is high,
// longer smooth blend for chill/romantic. Echo-out + filter sweep.
export function planSmartTransition(current, next, { baseSeconds = 8, mode = "Party", mood = null, decisionReason = null, phase = null } = {}) {
  const plan = planCrossfade(current, next, { baseSeconds, mode });
  const smooth = mode === "Chill" || mood === "Romantic" || mood === "Nostalgic";
  const punchy = !smooth && (mode === "Festival" || phase === "peak" || phase === "dip" || mood === "High energy");
  const seconds = smooth ? Math.min(14, Math.max(8, plan.seconds + 2))
    : punchy ? Math.min(6, Math.max(3, plan.seconds - 3))
    : Math.min(10, Math.max(4, plan.seconds));
  return {
    ...plan, seconds, echoOut: true, filterSweep: true, smart: true,
    reasoning: decisionReason
      ? `${decisionReason} · crossfading ${seconds}s${plan.playbackRate !== 1 ? `, tempo-sync ${(plan.playbackRate * 100).toFixed(1)}%` : ""}`
      : `AI: smart mix — echoing out + filter sweep, crossfading ${seconds}s${next?.bpm ? `, next track ${next.bpm} BPM` : ""}`
  };
}
