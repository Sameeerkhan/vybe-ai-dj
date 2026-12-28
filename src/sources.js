// Multi-source open music sourcing — no signup, no API keys.
// Sources verified live (28 Dec 2026) for CORS audio into the WebAudio mixer:
//  - Audius: discoveryprovider.audius.co, stream redirects, CORS *
//  - HearThis.at: api-v2.hearthis.at search CORS *, stream75.hearthis.at CORS *
//    (strong Bollywood/Punjabi DJ uploads, BPM + key metadata)
//  - Internet Archive: archive.org advancedsearch/metadata CORS *, download
//    redirects to ia*.us.archive.org with CORS * (old recordings, community
//    uploads; individual files filtered to DJ-usable durations)
// Rejected after live checks: ccMixter (API no CORS, audio hotlink 403),
// Jamendo (needs personal client_id), Openverse (anonymous 429/403),
// Free Music Archive (no keyless API).
// Honest catalogue note: remixes/mashups/independent/old recordings —
// not current Bollywood/Hollywood master recordings.
import { buildQueries, searchAudius, trendingAudius, fitScore } from "./audius.js";
import { parseBrief, applyBriefToSelection, passesBrief } from "./brief.js";

const usable = t => t && t.duration >= 60 && t.duration <= 900;

// ---------- HearThis.at ----------
const NOTE_SHARP = { Ab: "G♯", Bb: "A♯", Db: "C♯", Eb: "D♯", Gb: "F♯" };
export function normalizeHearThisKey(key) {
  if (!key) return null;
  const m = String(key).trim().match(/^([A-G][b#]?)(m|min|minor|maj|major)?$/i);
  if (!m) return null;
  let note = m[1][0].toUpperCase() + (m[1][1] === "#" ? "♯" : m[1][1] === "b" ? "b" : "");
  if (NOTE_SHARP[note]) note = NOTE_SHARP[note];
  const minor = /^(m|min|minor)$/i.test(m[2] || "");
  return `${note} ${minor ? "minor" : "major"}`;
}

export function normalizeHearThisTrack(t, sourceQuery = "") {
  if (!t || !t.id || !t.stream_url || t.private === "1") return null;
  const bpm = Number(t.bpm) > 40 && Number(t.bpm) < 220 ? Math.round(Number(t.bpm)) : null;
  const hay = `${t.title} ${t.genre} ${t.tags} ${sourceQuery}`;
  return {
    id: `hearthis-${t.id}`,
    title: t.title || "Untitled",
    artist: t.user?.username || "HearThis artist",
    genre: t.genre || "DJ Mix",
    language: /punjabi/i.test(hay) ? "Punjabi" : /bollywood|hindi|desi|sangeet/i.test(hay) ? "Hindi" : "English",
    mood: null,
    bpm,
    bpmConfidence: bpm ? 0.75 : 0,
    key: normalizeHearThisKey(t.key),
    keyConfidence: t.key ? 0.7 : 0,
    duration: Number(t.duration) || 0,
    artwork: t.artwork_url || t.user?.avatar_url || null,
    playCount: Number(t.playback_count) || 0,
    source: "HearThis",
    sourceQuery,
    url: t.stream_url
  };
}

export async function searchHearThis(query, count = 20, signal) {
  const res = await fetch(`https://api-v2.hearthis.at/search/?t=${encodeURIComponent(query)}&page=1&count=${count}`, { signal });
  if (!res.ok) throw new Error(`HearThis request failed (${res.status})`);
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map(t => normalizeHearThisTrack(t, query)).filter(usable);
}

// ---------- Internet Archive ----------
const JUNK = /quran|podcast|news|lecture|sermon|audiobook|spoken|interview|radio show|jukebox|non.?stop|full album|collection|compilation/i;
export function archiveQuery(terms) {
  const clean = terms.replace(/[^\w\s]/g, " ").split(/\s+/).filter(w => w.length > 2 && !/remix|mashup|music|song|songs/i.test(w));
  const title = clean.length ? `title:(${clean.join(" OR ")})` : "title:(music)";
  return `mediatype:audio AND (collection:opensource_audio OR collection:audio_music) AND ${title} AND NOT collection:(podcasts OR audio_religion OR audio_islamic OR librivoxaudio)`;
}

export function normalizeArchiveFiles(item, files, sourceQuery = "") {
  if (!item?.identifier || JUNK.test(item.title || "")) return [];
  return (files || [])
    .filter(f => /\.(mp3|m4a|ogg)$/i.test(f.name || ""))
    .map(f => ({ f, duration: parseFloat(f.length) || 0 }))
    .filter(({ duration }) => duration >= 60 && duration <= 600)
    .slice(0, 3)
    .map(({ f, duration }) => {
      const fileTitle = (f.title || f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")).trim();
      const hay = `${item.title} ${fileTitle} ${sourceQuery}`;
      return {
        id: `archive-${item.identifier}-${f.name}`,
        title: fileTitle.length > 3 && !/^(side|track|part)\s*\w+$/i.test(fileTitle) ? fileTitle : item.title,
        artist: Array.isArray(item.creator) ? item.creator[0] : (item.creator || "Internet Archive"),
        genre: /bollywood|hindi/i.test(hay) ? "Bollywood" : "Archive",
        language: /punjabi/i.test(hay) ? "Punjabi" : /bollywood|hindi/i.test(hay) ? "Hindi" : "English",
        mood: null,
        bpm: null, // Archive has no BPM metadata — Smart Mix uses structural timing
        bpmConfidence: 0,
        key: null,
        keyConfidence: 0,
        duration: Math.round(duration),
        artwork: `https://archive.org/services/img/${item.identifier}`,
        playCount: item.downloads || 0,
        source: "Archive",
        sourceQuery,
        url: `https://archive.org/download/${item.identifier}/${encodeURIComponent(f.name)}`
      };
    });
}

export async function searchArchive(query, signal, maxItems = 8) {
  const params = new URLSearchParams({ q: archiveQuery(query), rows: "15", output: "json" });
  ["identifier", "title", "creator", "downloads"].forEach(fl => params.append("fl[]", fl));
  params.append("sort[]", "downloads desc");
  const res = await fetch(`https://archive.org/advancedsearch.php?${params}`, { signal });
  if (!res.ok) throw new Error(`Archive request failed (${res.status})`);
  const data = await res.json();
  const docs = (data.response?.docs || []).filter(d => !JUNK.test(d.title || "")).slice(0, maxItems);
  const metas = await Promise.allSettled(docs.map(async doc => {
    const r = await fetch(`https://archive.org/metadata/${doc.identifier}`, { signal });
    if (!r.ok) return [];
    const meta = await r.json();
    return normalizeArchiveFiles(doc, meta.files, query);
  }));
  return metas.flatMap(m => m.status === "fulfilled" ? m.value : []);
}

// ---------- Orchestration ----------
function dedupeRank(tracks, selection) {
  const byId = new Map(), byTitle = new Map();
  tracks.filter(usable).forEach(t => {
    const titleKey = `${t.title.toLowerCase().replace(/[^\w]/g, "")}|${t.artist.toLowerCase().replace(/[^\w]/g, "")}`;
    if (byId.has(t.id) || byTitle.has(titleKey)) return;
    byId.set(t.id, t); byTitle.set(titleKey, t);
  });
  const parsed = selection.briefParsed || parseBrief(selection.brief || "");
  const ranked = [...byId.values()]
    .map(t => ({ ...t, source: t.source || "Audius", fit: fitScore(t, selection) + (t.source === "HearThis" ? 0.5 : 0) }))
    .sort((a, b) => b.fit - a.fit);
  // Explicit brief exclusions / "only X" are hard filters — unless they
  // would empty the pool, in which case keep the best-ranked remainder
  // rather than giving the user nothing.
  const kept = ranked.filter(t => passesBrief(t, parsed));
  return kept.length >= 8 ? kept : ranked;
}

export async function sourceTracks(rawSelection) {
  const parsed = rawSelection.briefParsed || parseBrief(rawSelection.brief || "");
  const selection = applyBriefToSelection(rawSelection, parsed); // brief wins
  const queries = buildQueries(selection); // up to 10 broadened queries, brief first
  const jobs = [
    ...queries.map(q => searchAudius(q, 50)),
    // second Audius page for the two most relevant queries
    ...queries.slice(0, 2).map(q => searchAudius(q, 50, undefined, 50)),
    trendingAudius(50),
    ...queries.slice(0, 6).map(q => searchHearThis(q, 20)),
    ...queries.slice(0, 2).map(q => searchArchive(q))
  ];
  const results = await Promise.allSettled(jobs);
  const tracks = results.flatMap(r => r.status === "fulfilled" ? r.value : []);
  if (!tracks.length) throw new Error("All music sources unreachable");
  return dedupeRank(tracks, selection).slice(0, 150);
}

export async function searchAllSources(query, signal) {
  const results = await Promise.allSettled([
    searchAudius(query, 25, signal),
    searchAudius(`${query} remix`, 25, signal),
    searchHearThis(query, 25, signal),
    searchArchive(query, signal, 6)
  ]);
  const tracks = results.flatMap(r => r.status === "fulfilled" ? r.value : []);
  if (!tracks.length && results.every(r => r.status === "rejected")) throw new Error("Search failed");
  return dedupeRank(tracks, {}).slice(0, 30);
}
