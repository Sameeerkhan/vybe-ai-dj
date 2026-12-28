// Audius public API sourcing — no signup, no API key.
// Catalogue note: Audius hosts independent artists, remixes and mashups.
// It does NOT carry original Bollywood/Hollywood master recordings.
import { parseBrief, applyBriefToSelection, briefTrackScore } from "./brief.js";
const BASE = "https://discoveryprovider.audius.co/v1";
const APP = "app_name=VYBE";

// Map UI selections to Audius search queries.
export const GENRE_QUERIES = {
  "Bollywood": ["bollywood remix", "bollywood mashup", "bollywood dj", "hindi dj remix", "bollywood party", "desi remix"],
  "Punjabi": ["punjabi remix", "punjabi mashup", "punjabi dj", "bhangra remix", "punjabi club"],
  "EDM": ["edm festival", "big room edm", "festival drop", "edm party", "mainstage edm"],
  "House": ["house music", "house remix", "club house"],
  "Deep House": ["deep house"],
  "Tech House": ["tech house"],
  "Progressive House": ["progressive house"],
  "Trance": ["trance"],
  "Hip-Hop": ["hip hop"],
  "R&B": ["rnb"],
  "Afrobeat": ["afrobeat"],
  "Commercial Pop": ["pop remix", "top 40 pop", "pop hits", "dance pop remix"],
  "Retro Bollywood": ["old bollywood remix", "retro hindi remix", "90s bollywood remix", "old hindi dj"],
  "Sufi": ["sufi remix", "sufi house"],
  "Desi Fusion": ["desi fusion", "indian fusion electronic"],
  "International Hits": ["pop hits remix", "dance hits"]
};
export const LANG_QUERIES = {
  "Hindi": ["hindi remix", "bollywood", "hindi dj", "hindi mashup"],
  "English": ["english pop remix"],
  "Punjabi": ["punjabi"],
  "Urdu": ["urdu remix", "ghazal remix"],
  "Arabic": ["arabic house"],
  "Spanish": ["spanish latin dance"],
  "French": ["french house"],
  "Tamil": ["tamil remix"],
  "Telugu": ["telugu remix"],
  "Multilingual": ["mashup remix"]
};
export const MOOD_QUERIES = {
  "Feel-good": ["feel good dance"],
  "Romantic": ["romantic remix"],
  "Nostalgic": ["retro remix"],
  "High energy": ["party remix", "festival drop"],
  "Dark & driving": ["dark techno"],
  "Feel-good wedding": ["wedding party bollywood", "sangeet remix"]
};
export const DJ_QUERIES = {
  desi: ["bollywood edm remix", "desi party remix"],
  mashup: ["bollywood mashup", "hindi mashup"],
  punjabi: ["punjabi hip hop remix", "punjabi club"],
  progressive: ["progressive house melodic"],
  festival: ["festival edm big room"],
  melodic: ["melodic techno", "melodic house"]
};

export function buildQueries(selection = {}) {
  const parsed = selection.briefParsed || parseBrief(selection.brief || "");
  // Explicit brief instructions win over Shape-your-sound selections.
  const { djId, genres = [], langs = [], mood, mode } = applyBriefToSelection(selection, parsed);
  const queries = [];
  const add = (list) => (list || []).forEach(q => { if (!queries.includes(q)) queries.push(q); });
  add(parsed.queries); // artist / occasion / era / only / more — first priority
  add(DJ_QUERIES[djId]);
  genres.slice(0, 3).forEach(g => add((GENRE_QUERIES[g] || [g.toLowerCase()]).slice(0, 3)));
  langs.slice(0, 2).forEach(l => add((LANG_QUERIES[l] || []).slice(0, 2)));
  add(MOOD_QUERIES[mood]);
  if (mode === "Festival") add(["festival edm"]);
  if (mode === "Chill") add(["chill deep house"]);
  return queries.slice(0, 10);
}

// Audius musical_key e.g. "G flat minor" -> "F♯ minor" for Camelot lookup.
const FLAT_TO_SHARP = { "D flat": "C♯", "E flat": "D♯", "G flat": "F♯", "A flat": "G♯", "B flat": "A♯" };
export function normalizeKey(key) {
  if (!key) return null;
  const m = key.match(/^([A-G])(?:\s(flat|sharp))?\s(major|minor)$/i);
  if (!m) return null;
  let note = m[1].toUpperCase();
  if (m[2]?.toLowerCase() === "flat") note = FLAT_TO_SHARP[`${note} flat`] || note;
  if (m[2]?.toLowerCase() === "sharp") note = `${note}♯`;
  return `${note} ${m[3].toLowerCase()}`;
}

export function normalizeTrack(t, sourceQuery = "") {
  if (!t || !t.id || t.is_streamable === false || t.is_delete) return null;
  const bpm = t.bpm ? Math.round(t.bpm) : null;
  return {
    id: `audius-${t.id}`,
    audiusId: t.id,
    title: t.title || "Untitled",
    artist: t.user?.name || t.user?.handle || "Audius artist",
    genre: t.genre || "Electronic",
    language: /bollywood|hindi/i.test(`${t.title} ${t.tags || ""} ${sourceQuery}`) ? "Hindi"
      : /punjabi/i.test(`${t.title} ${t.tags || ""} ${sourceQuery}`) ? "Punjabi" : "English",
    mood: t.mood || null,
    bpm,
    bpmConfidence: bpm ? 0.8 : 0, // Audius analysed metadata, not our estimate
    key: normalizeKey(t.musical_key),
    keyConfidence: t.musical_key ? 0.7 : 0,
    duration: t.duration || 0,
    artwork: t.artwork?.["480x480"] || t.artwork?.["150x150"] || null,
    playCount: t.play_count || 0,
    source: "Audius",
    sourceQuery,
    url: `${BASE}/tracks/${t.id}/stream?${APP}`
  };
}

// Score how well a track fits the current DJ/genre/language/mood selection,
// plus whatever the Tell-your-DJ brief asked for (artist/era/occasion/tempo).
export function fitScore(track, selection = {}) {
  const { genres = [], langs = [], mood } = selection;
  let score = Math.min(6, Math.log10((track.playCount || 0) + 1)); // popularity, capped
  const hay = `${track.title} ${track.genre} ${track.sourceQuery}`.toLowerCase();
  genres.forEach(g => { if (hay.includes(g.toLowerCase().split(" ")[0])) score += 4; });
  if (langs.includes(track.language)) score += 3;
  if (mood && track.mood && mood.toLowerCase().includes(track.mood.toLowerCase())) score += 2;
  if (track.bpm) score += 1;
  if (track.duration >= 90 && track.duration <= 480) score += 1; // DJ-usable length
  if (track.duration > 900) score -= 4; // long mixes break the queue flow
  score += briefTrackScore(track, selection.briefParsed || parseBrief(selection.brief || ""));
  return score;
}

async function fetchJson(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Audius request failed (${res.status})`);
  return res.json();
}

export async function searchAudius(query, limit = 50, signal, offset = 0) {
  const data = await fetchJson(`${BASE}/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}&offset=${offset}&${APP}`, signal);
  return (data.data || []).map(t => normalizeTrack(t, query)).filter(Boolean);
}

export async function trendingAudius(limit = 20) {
  const data = await fetchJson(`${BASE}/tracks/trending?limit=${limit}&${APP}`);
  return (data.data || []).map(t => normalizeTrack(t, "trending")).filter(Boolean);
}

// Fetch across all mapped queries, dedupe, rank by fit.
export async function sourceTracks(selection) {
  const queries = buildQueries(selection);
  const results = await Promise.allSettled(queries.map(q => searchAudius(q)));
  const byId = new Map();
  results.forEach(r => {
    if (r.status === "fulfilled") r.value.forEach(t => { if (!byId.has(t.id)) byId.set(t.id, t); });
  });
  let tracks = [...byId.values()];
  if (!tracks.length) tracks = await trendingAudius();
  return tracks
    .map(t => ({ ...t, fit: fitScore(t, selection) }))
    .sort((a, b) => b.fit - a.fit);
}
