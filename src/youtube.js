// YouTube DJ mode — pure logic (URL parsing, mix timing, transition
// effect planning, volume curves).
//
// Honest scope: YouTube audio stays inside YouTube's official IFrame
// player. We only use official API controls (play/pause/seek/volume/
// cue). There is NO beatmatching, EQ or echo on the YouTube audio
// itself, and no BPM/energy data — Smart timing here is structural
// (duration + elapsed + strategy variety). The "extra effects" are
// app-generated WebAudio layers (riser/whoosh/impact) plus volume
// automation (crossfade curve, stutter chops, ducking) on the players.
import { seedHash } from "./aiDj.js";
// Stronger avalanche mix so similar track IDs still vary.
function hash(str) { let h = seedHash(str); h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b); h ^= h >>> 16; return h >>> 0; }
import { cuePoint } from "./cue.js";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,}$/;

// Parse a pasted YouTube link. Accepts watch / youtu.be / shorts /
// embed / live / music.youtube.com URLs, playlist URLs, a video URL
// carrying a playlist (both returned), and a bare 11-char video ID.
// Returns { videoId, playlistId } with nulls, or null if not YouTube.
export function parseYouTubeUrl(input = "") {
  const raw = String(input).trim();
  if (!raw) return null;
  if (VIDEO_ID.test(raw)) return { videoId: raw, playlistId: null };
  let url;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); }
  catch { return null; }
  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  if (!["youtube.com", "music.youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let videoId = null;
  const v = url.searchParams.get("v");
  if (v && VIDEO_ID.test(v)) videoId = v;
  if (!videoId && host === "youtu.be" && parts[0] && VIDEO_ID.test(parts[0])) videoId = parts[0];
  if (!videoId && ["shorts", "embed", "live", "v"].includes(parts[0]) && parts[1] && VIDEO_ID.test(parts[1])) videoId = parts[1];
  const list = url.searchParams.get("list");
  const playlistId = list && PLAYLIST_ID.test(list) && !list.startsWith("RD") ? list : null;
  // RD… are auto-generated "mix" lists the IFrame API can't load as a
  // playlist reliably; treat them as no playlist.
  if (!videoId && !playlistId) return null;
  return { videoId, playlistId };
}

// Several pasted links (newline / space / comma separated) -> items.
export function parseYouTubeLinks(text = "") {
  const tokens = String(text).split(/[\s,]+/).filter(Boolean);
  const out = [];
  for (const tok of tokens) {
    const parsed = parseYouTubeUrl(tok);
    if (parsed) out.push(parsed);
  }
  return out;
}

// Queue item factory + dedupe by videoId (keep first, keep order).
export function ytTrack(videoId, title = "", duration = 0) {
  return { id: `yt-${videoId}`, videoId, title: title || `YouTube video ${videoId}`,
    artist: "YouTube", genre: "YouTube", duration: duration || 0, bpm: null, source: "YouTube" };
}
export function dedupeYtQueue(items = []) {
  const seen = new Set(); const out = [];
  for (const it of items) {
    if (!it?.videoId || seen.has(it.videoId)) continue;
    seen.add(it.videoId); out.push(it);
  }
  return out;
}

// Cue point for an incoming YouTube track: reuse the remix cue brain
// (hook/drop estimate). No BPM, so no phrase alignment — structural.
export function ytCuePoint({ track, mixMode = "smart", mode = "Party", mood = null,
  brief = null, setPosition = 0, previousCueStrategy = null } = {}) {
  const romantic = mood === "Romantic" || brief?.occasion?.id === "romantic";
  return cuePoint({ track: { ...track, bpm: null }, mixMode, mode, mood, brief,
    setPosition, previousCueStrategy, strategy: romantic ? "gentle-start" : null });
}

// When should the AI mix out of the current YouTube track?
// elapsed = played seconds since cue; duration = full video length;
// position = absolute seconds in the video.
// Quick: fixed interval. Full: near the end. Smart: structural hook
// window with per-track strategy variety (no energy/BPM signal here).
const SMART_WINDOW = {
  Party:    { earliest: 55, target: 82, latest: 108 },
  Festival: { earliest: 50, target: 72, latest: 96 },
  Chill:    { earliest: 90, target: 122, latest: 152 }
};
const STRATEGY_SHIFT = {
  "hook-payoff": 0, "pre-hook-twist": -26, "early-chorus": -16, "ride-second-drop": 28
};
export const YT_STRATEGIES = Object.keys(STRATEGY_SHIFT);

export function chooseYtStrategy({ trackId = "", setPosition = 0, previousStrategy = null } = {}) {
  const pool = YT_STRATEGIES.filter(s => s !== previousStrategy);
  return pool[hash(`yt-strat:${trackId}#${setPosition}`) % pool.length];
}

export function ytMixDecision({ elapsed = 0, duration = 0, position = null,
  mixMode = "smart", mixAfterSeconds = 45, crossfadeSeconds = 8,
  mode = "Party", mood = null, trackId = "", setPosition = 0,
  previousStrategy = null, strategy = null, crowdHeat = null } = {}) {
  const pos = position ?? elapsed;
  const dur = Number.isFinite(duration) && duration > 0 ? duration : null;
  const remaining = dur ? dur - pos : null;
  if (mixMode === "quick") {
    const mixAt = Math.max(15, mixAfterSeconds);
    const due = elapsed >= mixAt || (remaining !== null && remaining <= crossfadeSeconds + 1);
    return { due, mixAt, nextMixIn: Math.max(0, Math.ceil(mixAt - elapsed)),
      strategy: "quick", state: due ? "mixing" : "playing",
      reason: due ? "AI: quick mix point reached — switching on the phrase."
        : `AI: quick mix in ${Math.max(0, Math.ceil(mixAt - elapsed))}s.` };
  }
  if (mixMode === "full") {
    const due = remaining !== null && remaining <= crossfadeSeconds + 1;
    return { due, mixAt: dur ? dur - crossfadeSeconds : null,
      nextMixIn: remaining !== null ? Math.max(0, Math.ceil(remaining - crossfadeSeconds)) : null,
      strategy: "full", state: due ? "mixing" : "playing",
      reason: due ? "AI: song ending — mixing into the next one."
        : "AI: full song mode — letting it play to the end." };
  }
  // Smart (structural): hook window, varied per track.
  const strat = YT_STRATEGIES.includes(strategy) ? strategy
    : chooseYtStrategy({ trackId, setPosition, previousStrategy });
  const w = { ...(SMART_WINDOW[mode] ?? SMART_WINDOW.Party) };
  if (mood === "Romantic" || mood === "Nostalgic") { w.earliest += 20; w.target += 24; w.latest += 28; }
  if (mood === "High energy") { w.earliest -= 5; w.target -= 5; }
  if (crowdHeat !== null && crowdHeat !== undefined) {
    const sh = crowdHeat >= 72 ? 18 : crowdHeat <= 38 ? -22 : 0;
    w.earliest += sh; w.target += sh; w.latest += sh;
  }
  let target = w.target + STRATEGY_SHIFT[strat]
    + ((hash(`yt-wobble:${trackId}#${setPosition}`) % 3) - 1) * 4;
  let earliest = Math.max(35, w.earliest + STRATEGY_SHIFT[strat]);
  let latest = w.latest + STRATEGY_SHIFT[strat];
  if (dur && dur < 180) { // short video: still mix in between
    earliest = Math.min(earliest, Math.max(30, dur * 0.32));
    target = Math.min(target, Math.max(earliest + 8, dur * 0.48));
    latest = Math.min(latest, Math.max(target + 8, dur * 0.66));
  }
  // Never ride into the outro tail.
  if (dur) latest = Math.min(latest, Math.max(target, dur - crossfadeSeconds - 8));
  target = Math.min(Math.max(target, earliest), latest);
  const due = elapsed >= target || (remaining !== null && remaining <= crossfadeSeconds + 1 && elapsed >= earliest);
  const label = { "hook-payoff": "hook payoff", "pre-hook-twist": "pre-hook twist",
    "early-chorus": "early chorus switch", "ride-second-drop": "riding the second drop" }[strat];
  return { due, mixAt: target, earliest, latest, strategy: strat, strategyLabel: label,
    nextMixIn: Math.max(0, Math.ceil(target - elapsed)),
    state: due ? "mixing" : elapsed < earliest ? "building" : "peak",
    reason: due
      ? `AI: ${label} — mixing into the next track now (structural timing, no BPM on YouTube).`
      : `AI: ${label} planned — est. mix in ${Math.max(0, Math.ceil(target - elapsed))}s.` };
}

// --- Transition effects (layered WebAudio + volume automation) ---
export const YT_EFFECTS = ["riser", "whoosh", "impact", "stutter", "duck"];
export const YT_EFFECT_LABELS = { riser: "RISER", whoosh: "WHOOSH", impact: "IMPACT",
  stutter: "STUTTER", duck: "DUCK" };
const EFFECT_WEIGHTS = {
  Party:    { riser: 26, whoosh: 24, impact: 18, stutter: 18, duck: 14 },
  Festival: { riser: 30, whoosh: 20, impact: 24, stutter: 16, duck: 10 },
  Chill:    { riser: 14, whoosh: 30, impact: 6,  stutter: 8,  duck: 42 }
};

// Pick this transition's effect: seeded, weighted, never same as last.
export function chooseYtEffect({ trackId = "", setPosition = 0, mode = "Party",
  mood = null, previousEffect = null, enabled = true } = {}) {
  if (!enabled) return null;
  const weights = { ...(EFFECT_WEIGHTS[mode] ?? EFFECT_WEIGHTS.Party) };
  if (mood === "Romantic" || mood === "Nostalgic") { weights.duck += 22; weights.whoosh += 10; weights.impact = 2; weights.stutter = 4; }
  if (mood === "High energy") { weights.impact += 10; weights.stutter += 8; weights.duck = Math.max(4, weights.duck - 6); }
  if (previousEffect && YT_EFFECTS.includes(previousEffect)) weights[previousEffect] = 0;
  const total = YT_EFFECTS.reduce((a, k) => a + weights[k], 0);
  let roll = (hash(`yt-fx:${trackId}#${setPosition}`) % 10000) / 10000 * total;
  for (const k of YT_EFFECTS) { if (roll < weights[k]) return k; roll -= weights[k]; }
  return "whoosh";
}

// Plan one transition: duration, effect, and the volume automation.
// Volumes are 0..100 (YouTube setVolume scale), sampled by progress.
export function planYtTransition({ mixMode = "smart", mode = "Party", mood = null,
  baseSeconds = 8, trackId = "", setPosition = 0, previousEffect = null,
  effectsEnabled = true, masterVolume = 82, romantic = false } = {}) {
  const seconds = romantic ? Math.min(16, Math.max(10, baseSeconds + 4))
    : mixMode === "quick" ? Math.min(6, Math.max(3, baseSeconds - 2))
    : mode === "Chill" || mood === "Romantic" ? Math.min(12, baseSeconds + 3)
    : Math.max(4, Math.min(9, baseSeconds));
  const effect = romantic ? (effectsEnabled ? (previousEffect === "duck" ? "whoosh" : "duck") : null)
    : chooseYtEffect({ trackId, setPosition, mode, mood, previousEffect, enabled: effectsEnabled });
  const lines = {
    riser: "AI: riser building under the mix — next drop incoming…",
    whoosh: "AI: whoosh sweep into the next track…",
    impact: "AI: impact hit on the switch — crowd moment…",
    stutter: "AI: echo-chop stutter on the outgoing track…",
    duck: "AI: ducking the outgoing track under the next hook…"
  };
  return { seconds, effect, masterVolume,
    reasoning: effect ? lines[effect] : "AI: clean volume crossfade into the next track." };
}

// Equal-power crossfade volumes at progress p (0..1), with effect
// shaping: stutter chops the outgoing deck, duck dips it early.
export function ytVolumesAt(progress, { effect = null, masterVolume = 82, mashup = false } = {}) {
  const p = Math.min(1, Math.max(0, progress));
  let out = Math.cos(p * Math.PI / 2);
  let into = Math.sin(p * Math.PI / 2);
  if (effect === "stutter" && p > 0.25 && p < 0.95) {
    // Echo-style chops: 6 gates across the second half, deepening.
    const gate = Math.floor((p - 0.25) / 0.7 * 6);
    if (gate % 2 === 1) out *= 0.12;
  }
  if (effect === "duck") {
    out *= 1 - 0.55 * Math.sin(Math.min(1, p * 1.6) * Math.PI / 2);
    into = Math.min(1, into * 1.08);
  }
  if (effect === "impact" && p < 0.12) out *= 0.35 + p / 0.12 * 0.65; // brief dip before the hit lands
  if (mashup) { // both decks audible: hook layered over the beat
    const lift = Math.sin(p * Math.PI);
    out = Math.min(1, out + lift * 0.45); into = Math.min(1, into + lift * 0.45);
  }
  const scale = Math.min(100, Math.max(0, masterVolume));
  return { out: Math.round(out * scale), into: Math.round(into * scale) };
}

// Embed-restricted / unavailable error codes from the IFrame API.
export function ytErrorMessage(code) {
  if (code === 101 || code === 150) return "That video can't be embedded — skipping to the next one.";
  if (code === 100) return "That video is unavailable — skipping to the next one.";
  if (code === 2) return "Invalid YouTube link — skipping.";
  return "YouTube playback error — skipping to the next one.";
}
