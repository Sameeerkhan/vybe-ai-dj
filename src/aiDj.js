// VYBE AI DJ brain: heuristic mixing intelligence.
// Reads crowd mode + mood + genre/language, picks the next track, decides
// crossfade timing/duration and tempo sync, and explains its reasoning.
// Honest scope: rule-based sequencing + approximate tempo matching (±6%
// playback rate), not neural beat-grid/phrase analysis.
import { tempoRatio } from "./audioAnalysis.js";

const ENERGY_TARGET = { Chill: 105, Party: 124, Festival: 132 };
const MOOD_BPM_BONUS = {
  "High energy": 6, "Dark & driving": 4, "Feel-good": 2,
  "Feel-good wedding": 2, "Romantic": -10, "Nostalgic": -4
};

export function targetBpm({ mode = "Party", mood, progress = 0 } = {}) {
  // Energy arc: start a little under target, peak mid-late set.
  const arc = progress < 0.2 ? -6 : progress > 0.8 ? -2 : 4;
  return (ENERGY_TARGET[mode] ?? 124) + (MOOD_BPM_BONUS[mood] ?? 0) + arc;
}

// Score a candidate as the next track after `current`.
export function scoreCandidate(candidate, current, context = {}) {
  const { mode = "Party", mood, genres = [], langs = [], playedIds = [], recentArtists = [], progress = 0 } = context;
  if (playedIds.includes(candidate.id)) return -Infinity; // no repeats
  let score = candidate.fit || 0;
  const target = targetBpm({ mode, mood, progress });
  if (candidate.bpm) score -= Math.abs(candidate.bpm - target) * 0.25; // energy progression
  if (current?.bpm && candidate.bpm) score -= Math.abs(candidate.bpm - current.bpm) * 0.35; // smooth BPM step
  if (current?.key && candidate.key && candidate.key === current.key) score += 3; // harmonic match
  const hay = `${candidate.title} ${candidate.genre} ${candidate.sourceQuery || ""}`.toLowerCase();
  genres.forEach(g => { if (hay.includes(g.toLowerCase().split(" ")[0])) score += 2; });
  if (langs.includes(candidate.language)) score += 2;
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
  if (current?.key && next.key === current.key) bits.push(`same key (${next.key})`);
  if (context.mood) bits.push(`${context.mood.toLowerCase()} mood`);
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
