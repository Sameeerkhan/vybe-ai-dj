// "Tell your DJ" brief parser — pure, dependency-free, English + Hinglish.
// Turns a natural instruction ("shuru slow phir full party, sirf Punjabi,
// no sad songs, 90s wedding set, 1 hour") into structured intent that
// drives sourcing queries, ranking/filters, set sequencing (energy arc)
// and Smart Mix patience. Explicit brief instructions win over the
// Shape-your-sound selections; everything else complements them.
// Honest scope: keyword/pattern understanding, not an LLM. It recognises
// the vocabulary DJs/crowds actually use, in English and Hinglish.

const GENRE_PATTERNS = [
  ["Retro Bollywood", /\b(retro bollywood|old bollywood|purane gaane|purana bollywood)\b/],
  ["Bollywood", /\b(bollywood|hindi film|filmi)\b/],
  ["Punjabi", /\b(punjabi|bhangra|dhol)\b/],
  ["EDM", /\b(edm|electronic dance|big room|festival drop)\b/],
  ["Deep House", /\bdeep house\b/],
  ["Tech House", /\btech house\b/],
  ["Progressive House", /\bprogressive( house)?\b/],
  ["House", /\bhouse music\b|\bhouse\b(?!\s*party)/],
  ["Trance", /\btrance\b/],
  ["Hip-Hop", /\b(hip[\s-]?hop|rap)\b/],
  ["R&B", /\b(r&b|rnb|r and b)\b/],
  ["Afrobeat", /\b(afrobeat|afro|amapiano)\b/],
  ["Commercial Pop", /\b(pop|commercial hits|top 40|chart hits)\b/],
  ["Sufi", /\b(sufi|qawwali|qawali)\b/],
  ["Desi Fusion", /\b(desi fusion|indian fusion)\b/],
  ["International Hits", /\b(international|hollywood|english hits|global hits)\b/]
];
const LANG_PATTERNS = [
  ["Hindi", /\b(hindi|bollywood)\b/],
  ["Punjabi", /\bpunjabi\b/],
  ["English", /\b(english|hollywood)\b/],
  ["Urdu", /\b(urdu|ghazal)\b/],
  ["Arabic", /\barabic\b/],
  ["Spanish", /\b(spanish|latin|reggaeton)\b/],
  ["French", /\bfrench\b/],
  ["Tamil", /\btamil\b/],
  ["Telugu", /\btelugu\b/]
];

const KNOWN_ARTISTS = [
  "Arijit Singh","Diljit Dosanjh","Badshah","Yo Yo Honey Singh","Honey Singh","AP Dhillon",
  "Shreya Ghoshal","Sonu Nigam","Kishore Kumar","Lata Mangeshkar","Atif Aslam","Armaan Malik",
  "Neha Kakkar","Guru Randhawa","Sidhu Moose Wala","Karan Aujla","Pritam","Anirudh Ravichander",
  "A. R. Rahman","AR Rahman","Mohammed Rafi","Kumar Sanu","Udit Narayan","Alka Yagnik",
  "Martin Garrix","David Guetta","Alan Walker","Dua Lipa","Ed Sheeran","Taylor Swift",
  "Justin Bieber","The Weeknd","Drake","Eminem","Coldplay","Imagine Dragons","Calvin Harris",
  "Marshmello","Avicii","DJ Chetas","Nucleya","Lost Stories","Shankar Mahadevan","Sunidhi Chauhan",
  "Jubin Nautiyal","Darshan Raval","Harrdy Sandhu","Jass Manak","B Praak","Jaani","Vishal Mishra"
];

const OCCASIONS = [
  { id:"wedding", label:"Wedding / sangeet", mood:"Feel-good wedding", mode:"Party",
    re:/\b(wedding|shaadi|shadi|sangeet|baraat|barat|mehndi|haldi|reception|dulhan|dulha)\b/,
    queries:["sangeet remix","wedding party bollywood","baraat dhol remix"], terms:["sangeet","wedding","baraat","shaadi","dhol"] },
  { id:"birthday", label:"Birthday party", mood:"Feel-good", mode:"Party",
    re:/\b(birthday|janamdin|bday)\b/, queries:["birthday party remix","party hits remix"], terms:["birthday","party"] },
  { id:"gym", label:"Gym / workout", mood:"High energy", mode:"Festival",
    re:/\b(gym|workout|exercise|running|cardio|beast mode|pump)\b/,
    queries:["workout edm","gym motivation remix","phonk workout"], terms:["workout","gym","phonk","motivation"] },
  { id:"house-party", label:"House party", mood:"Feel-good", mode:"Party",
    re:/\b(house party|ghar ki party|home party|friends party|doston ki party)\b/,
    queries:["house party bollywood remix","party mashup"], terms:["party","mashup"] },
  { id:"road-trip", label:"Road trip / drive", mood:"Feel-good", mode:"Party",
    re:/\b(road trip|long drive|drive|driving|safar|highway)\b/,
    queries:["road trip hindi remix","drive playlist bollywood"], terms:["drive","road","safar"] },
  { id:"romantic", label:"Romantic date", mood:"Romantic", mode:"Chill",
    re:/\b(romantic date|date night|romantic|pyaar bhare|love songs|ishq|slow songs|slow romantic|purane gaane|purane romantic|old romantic|soft songs|slow gaane)\b/,
    queries:["romantic hindi remix","romantic bollywood mashup"], terms:["romantic","love","pyaar","ishq"] },
  { id:"breakup", label:"Breakup / sad", mood:"Nostalgic", mode:"Chill",
    re:/\b(breakup|break up|sad songs|dard bhare|bewafa|heartbreak|rona|udaas)\b/,
    queries:["sad hindi remix","breakup bollywood mashup","dard bhare gaane remix"], terms:["sad","breakup","dard","bewafa","heartbreak"] },
  { id:"sufi-night", label:"Sufi night", mood:"Nostalgic", mode:"Chill",
    re:/\b(sufi night|sufi|qawwali night|devotional|bhajan|spiritual)\b/,
    queries:["sufi remix","qawwali remix","sufi house"], terms:["sufi","qawwali"] }
];

const ERAS = [
  { id:"90s", label:"90s", re:/\b(90s|90's|nineties|nabbey|1990s)\b/, queries:["90s bollywood remix","90s hindi dj remix"], terms:["90s","90's","retro","old"] },
  { id:"2000s", label:"2000s", re:/\b(2000s|2000's|two thousands|2000 ke|2000s ke)\b/, queries:["2000s bollywood remix","2000s hindi mashup"], terms:["2000s","2000's"] },
  { id:"retro", label:"Retro / old classics", re:/\b(retro|old is gold|old classics|classic|purane|old songs|old bollywood|evergreen)\b/,
    queries:["old bollywood remix","retro hindi remix","evergreen bollywood mashup"], terms:["retro","old","classic","evergreen"] },
  { id:"latest", label:"Latest / trending", re:/\b(latest|new songs|newest|trending|fresh|naye gaane|naya|recent hits|2024|2025|2026)\b/,
    queries:["latest bollywood remix","trending hindi remix","new punjabi remix"], terms:["latest","new","trending","2025","2026"] }
];

const clean = (s) => ` ${String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim()} `;
const has = (re, t) => re.test(t);
const uniq = (a) => [...new Set(a.filter(Boolean))];

function detectArc(t) {
  // Order matters: specific shapes before generic energy words.
  if (/\b(starts?|shuru|begin|opening)\b[^.]{0,30}\b(slow|soft|chill|halka|dheere)\b/.test(t) ||
      /\b(slow start|soft start|shuru slow|dheere shuru|halka shuru|slow then|slow se shuru)\b/.test(t) ||
      /\b(build up slowly|slowly build|gradual build|dheere dheere (badhao|build|party|energy)|build hota jaye)\b/.test(t))
    return { id:"slow-peak", label:"Slow start → peak", patience:"patient" };
  if (/\b(slow start big finish|big finish|grand finish|end (with|on) (a )?bang|last mein full|aakhir mein full)\b/.test(t))
    return { id:"slow-peak", label:"Slow start → big finish", patience:"patient" };
  if (/\b(full power|full party|full energy|full on|dhamaka|banger(s)? (only|hi)|non[\s-]?stop party|peak (throughout|all|energy)|high energy throughout|starts? strong|shuru se (full|dhamaka|party)|pehle gaane se)\b/.test(t) ||
      /\bphir full party\b/.test(t))
    return { id:"peak", label:"Full power throughout", patience:"snappy" };
  if (/\b(chill throughout|full chill|relaxed|laid[\s-]?back|sukoon|shaant|calm|easy listening|background music|halka phulka)\b/.test(t))
    return { id:"chill", label:"Chill throughout", patience:"patient" };
  if (/\b(waves|up and down|ups and downs|kabhi slow kabhi fast|mix of slow and fast)\b/.test(t))
    return { id:"wave", label:"Waves — up & down", patience:"normal" };
  if (/\b(keeps? getting bigger|bigger and bigger|energy badhti|badhta jaye|rising energy|build(s|ing)? (up|energy))\b/.test(t))
    return { id:"build", label:"Building energy", patience:"normal" };
  if (/\b(wind down|slow down at (the )?end|end slow|aakhir mein slow|cool down)\b/.test(t))
    return { id:"wind-down", label:"Peak → wind down", patience:"patient" };
  return null;
}

function detectArtists(raw, t) {
  const found = [];
  for (const name of KNOWN_ARTISTS) {
    if (t.includes(` ${name.toLowerCase()} `) || t.includes(` ${name.toLowerCase()},`) ||
        new RegExp(`\\b${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)) found.push(name);
  }
  // "play X", "songs of X", "like X", "X ke gaane", "X wala/wali"
  const patterns = [
    /\b(?:play|plays|playing|add|include|bajao|chalao|lagao)\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2})/g,
    /\b(?:songs? of|music of|tracks? by|by)\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2})/g,
    /\blike\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2})/g,
    /\b([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2})\s+(?:ke gaane|ke songs|wala|wali|style)\b/g
  ];
  const stop = new Set(["Bollywood","Punjabi","Hindi","English","EDM","House","Party","Wedding","Sangeet","Romantic","Latest","Retro","Sufi","The","A","An","Full","Slow","Chill"]);
  for (const re of patterns) {
    let m;
    while ((m = re.exec(raw))) {
      const name = m[1].trim().replace(/\s+(Remix|Songs?|Music|Party|Set)$/i, "");
      if (name && !stop.has(name.split(" ")[0]) && name.length > 2) found.push(name);
    }
  }
  return uniq(found).slice(0, 4);
}

export function parseBrief(text = "") {
  const raw = String(text || "");
  const t = clean(raw);
  const arc = detectArc(t);
  const eras = ERAS.filter(e => e.re.test(t));
  // "no sad songs" is an exclusion, not a breakup occasion.
  const occasionText = t.replace(/\b(no|not|avoid|without|skip)\s+(sad|breakup|romantic|love)\b[^,.]*/g, " ");
  const occasion = OCCASIONS.find(o => o.re.test(occasionText)) || null;

  const genres = [], languages = [], excludeGenres = [], excludeLanguages = [];
  const boosts = {}, excludeTerms = [];
  let onlyGenres = null, onlyLanguages = null;

  const onlyMatch = t.match(/\b(?:only|just|sirf|bas)\s+([a-z&\- ]{3,30}?)(?=\b(?:songs?|music|tracks?|chalao|bajao|lagao|please|pls|set|party)\b|[,.]|$)/);
  for (const [name, re] of GENRE_PATTERNS) if (re.test(t)) genres.push(name);
  for (const [name, re] of LANG_PATTERNS) if (re.test(t)) languages.push(name);

  if (onlyMatch) {
    const frag = ` ${onlyMatch[1]} `;
    const g = GENRE_PATTERNS.filter(([, re]) => re.test(frag)).map(([n]) => n);
    const l = LANG_PATTERNS.filter(([, re]) => re.test(frag)).map(([n]) => n);
    if (g.length) onlyGenres = g;
    if (l.length) onlyLanguages = l;
    // "sirf Punjabi chalao" — Punjabi is both genre and language here.
    if (/\bpunjabi\b/.test(frag)) { onlyGenres = uniq([...(onlyGenres || []), "Punjabi"]); onlyLanguages = uniq([...(onlyLanguages || []), "Punjabi"]); }
    if (/\bbollywood\b/.test(frag)) { onlyLanguages = uniq([...(onlyLanguages || []), "Hindi"]); }
  }

  // Exclusions: "no X", "avoid X", "without X", "X nahi", "X mat"
  const exclusionFrags = [];
  for (const m of t.matchAll(/\b(?:no|not|avoid|without|skip|remove|bilkul nahi)\s+([a-z&\- ]{3,28}?)(?=[,.]|\b(?:songs?|music|tracks?|please|pls|only|but|aur|and)\b|$)/g))
    exclusionFrags.push(m[1]);
  for (const m of t.matchAll(/\b([a-z&\- ]{3,24}?)\s+(?:nahi|nahin|mat)\b/g)) exclusionFrags.push(m[1]);
  for (const frag of exclusionFrags) {
    const f = ` ${frag} `;
    for (const [name, re] of GENRE_PATTERNS) if (re.test(f)) excludeGenres.push(name);
    for (const [name, re] of LANG_PATTERNS) if (re.test(f)) excludeLanguages.push(name);
    if (/\b(sad|breakup|dard|bewafa|heartbreak|rona|udaas)\b/.test(f)) excludeTerms.push("sad", "breakup", "dard", "bewafa", "heartbreak");
    if (/\b(slow|dheere|boring|sleepy)\b/.test(f)) excludeTerms.push("__slow__");
    if (/\b(romantic|love)\b/.test(f)) excludeTerms.push("romantic", "love");
    if (/\b(old|retro|purane)\b/.test(f)) excludeTerms.push("retro", "old");
  }

  // "more Bollywood less English" / "zyada Punjabi kam EDM"
  for (const m of t.matchAll(/\b(?:more|zyada|jada)\s+([a-z&\- ]{3,24}?)(?=[,.]|\b(?:less|kam|and|aur|please)\b|$)/g)) {
    const f = ` ${m[1]} `;
    for (const [name, re] of [...GENRE_PATTERNS, ...LANG_PATTERNS]) if (re.test(f)) boosts[name] = (boosts[name] || 0) + 6;
  }
  for (const m of t.matchAll(/\b(?:less|kam|fewer)\s+([a-z&\- ]{3,24}?)(?=[,.]|\b(?:more|zyada|and|aur|please)\b|$)/g)) {
    const f = ` ${m[1]} `;
    for (const [name, re] of [...GENRE_PATTERNS, ...LANG_PATTERNS]) if (re.test(f)) boosts[name] = (boosts[name] || 0) - 6;
  }

  if (boosts.Bollywood && boosts.Hindi === boosts.Bollywood) delete boosts.Hindi; // same word, one chip
  if (boosts.Punjabi) { /* genre+language share the name already */ }
  const artists = detectArtists(raw, t);

  // Tempo: explicit BPM wins, else fast/slow words.
  let targetBpm = null, tempo = null;
  const bpmMatch = t.match(/\b(\d{2,3})\s*bpm\b/);
  if (bpmMatch) { const v = Number(bpmMatch[1]); if (v >= 60 && v <= 180) { targetBpm = v; tempo = v >= 122 ? "fast" : v <= 105 ? "slow" : null; } }
  if (!targetBpm) {
    if (/\b(fast|high bpm|tez|speed|dhamaka beats|bangers?)\b/.test(t) && !excludeTerms.includes("__slow__")) { tempo = "fast"; targetBpm = 128; }
    else if (/\b(slow|dheere|slow tempo|low bpm|halka)\b/.test(t) && arc?.id !== "slow-peak") { tempo = "slow"; targetBpm = 100; }
  }

  // Duration: "30 minute set", "1 hour", "dedh ghanta", "aadha ghanta"
  let durationMinutes = null;
  const durM = t.match(/\b(\d{1,3})\s*(?:min|mins|minute|minutes)\b/);
  const durH = t.match(/\b(\d+(?:\.\d+)?)\s*(?:hour|hours|hr|hrs|ghanta|ghante)\b/);
  if (/\b(dedh ghanta|1\.5 hour)\b/.test(t)) durationMinutes = 90;
  else if (/\b(aadha ghanta|half hour|30 min)\b/.test(t)) durationMinutes = 30;
  else if (durH) durationMinutes = Math.round(Number(durH[1]) * 60);
  else if (durM) durationMinutes = Number(durM[1]);
  if (durationMinutes !== null) durationMinutes = Math.min(240, Math.max(5, durationMinutes));

  const moodHint = occasion?.mood ||
    (/\bromantic\b/.test(t) ? "Romantic" : /\bnostalgic|yaadein|old memories\b/.test(t) ? "Nostalgic"
    : /\bhigh energy|full power|dhamaka\b/.test(t) ? "High energy" : null);
  const modeHint = occasion?.mode ||
    (arc?.id === "chill" ? "Chill" : /\bfestival|big room|mainstage\b/.test(t) ? "Festival"
    : /\bparty|dhamaka\b/.test(t) ? "Party" : null);

  const queries = uniq([
    ...artists.flatMap(a => [`${a.toLowerCase()} remix`, `${a.toLowerCase()} mashup`]),
    ...(occasion?.queries || []),
    ...eras.flatMap(e => e.queries),
    ...(onlyGenres || []).map(g => `${g.toLowerCase()} remix`),
    ...Object.keys(boosts).filter(k => boosts[k] > 0).map(k => `${k.toLowerCase()} remix`)
  ]).slice(0, 6);

  const chips = uniq([
    arc?.label,
    ...eras.map(e => e.label),
    occasion?.label,
    ...(onlyGenres || []).map(g => `Only ${g}`),
    ...(onlyLanguages || []).filter(l => !(onlyGenres || []).includes(l)).map(l => `Only ${l}`),
    ...excludeGenres.map(g => `No ${g}`),
    ...excludeLanguages.filter(l => !excludeGenres.includes(l)).map(l => `No ${l}`),
    excludeTerms.includes("sad") ? "No sad songs" : null,
    excludeTerms.includes("__slow__") ? "No slow songs" : null,
    ...Object.entries(boosts).map(([k, v]) => v > 0 ? `More ${k}` : `Less ${k}`),
    ...artists.map(a => `Artist: ${a}`),
    targetBpm ? `~${targetBpm} BPM` : null,
    durationMinutes ? `${durationMinutes} min set` : null,
    ...genres.filter(g => !(onlyGenres || []).includes(g) && !excludeGenres.includes(g)).slice(0, 3)
  ]);

  return {
    raw, arc, eras, era: eras[0] || null, occasion,
    genres: uniq(genres), languages: uniq(languages),
    onlyGenres, onlyLanguages,
    excludeGenres: uniq(excludeGenres), excludeLanguages: uniq(excludeLanguages),
    excludeTerms: uniq(excludeTerms), boosts, artists,
    targetBpm, tempo, durationMinutes, moodHint, modeHint,
    patience: arc?.patience || (tempo === "fast" ? "snappy" : tempo === "slow" ? "patient" : "normal"),
    queries, chips,
    summary: chips.length ? chips.join(" · ") : null,
    understood: chips.length > 0
  };
}

// Brief wins over Shape-your-sound where it speaks; otherwise complement.
export function applyBriefToSelection(selection = {}, parsed = parseBrief(selection.brief || "")) {
  const genres = parsed.onlyGenres?.length ? parsed.onlyGenres
    : uniq([...parsed.genres, ...(selection.genres || [])]).filter(g => !parsed.excludeGenres.includes(g));
  const langs = parsed.onlyLanguages?.length ? parsed.onlyLanguages
    : uniq([...parsed.languages, ...(selection.langs || [])]).filter(l => !parsed.excludeLanguages.includes(l));
  return {
    ...selection,
    genres: genres.length ? genres : (selection.genres || []),
    langs: langs.length ? langs : (selection.langs || []),
    mood: parsed.moodHint || selection.mood,
    mode: parsed.modeHint || selection.mode,
    durationMinutes: parsed.durationMinutes || (selection.duration ? Number(selection.duration) : null),
    briefParsed: parsed
  };
}

const trackHay = (track) => `${track?.title || ""} ${track?.artist || ""} ${track?.genre || ""} ${track?.sourceQuery || ""}`.toLowerCase();

// Hard filters from explicit instructions. Returns false = keep out.
// Callers should relax if this empties the pool (catalogue is finite).
export function passesBrief(track, parsed) {
  if (!parsed?.understood) return true;
  const hay = trackHay(track);
  if (parsed.onlyLanguages?.length && track.language && !parsed.onlyLanguages.includes(track.language)) return false;
  if (parsed.onlyGenres?.length) {
    const ok = parsed.onlyGenres.some(g => hay.includes(g.toLowerCase().split(" ")[0]) ||
      (g === "Punjabi" && track.language === "Punjabi") || (g === "Bollywood" && track.language === "Hindi"));
    if (!ok) return false;
  }
  if (parsed.excludeLanguages?.includes(track.language)) return false;
  for (const g of parsed.excludeGenres || [])
    if (hay.includes(g.toLowerCase().split(" ")[0])) return false;
  for (const term of parsed.excludeTerms || []) {
    if (term === "__slow__") { if (track.bpm && track.bpm < 100) return false; }
    else if (hay.includes(term)) return false;
  }
  return true;
}

// Soft ranking contribution from the brief.
export function briefTrackScore(track, parsed) {
  if (!parsed?.understood) return 0;
  const hay = trackHay(track);
  let score = 0;
  for (const a of parsed.artists || []) if (hay.includes(a.toLowerCase())) score += 14;
  for (const [k, v] of Object.entries(parsed.boosts || {}))
    if (hay.includes(k.toLowerCase().split(" ")[0]) || track.language === k) score += v;
  for (const era of parsed.eras || []) if (era.terms.some(term => hay.includes(term))) score += 5;
  if (parsed.occasion?.terms?.some(term => hay.includes(term))) score += 5;
  if (parsed.targetBpm && track.bpm) score -= Math.abs(track.bpm - parsed.targetBpm) * 0.22;
  if (parsed.tempo === "fast" && track.bpm) score += track.bpm >= 122 ? 3 : track.bpm < 105 ? -4 : 0;
  if (parsed.tempo === "slow" && track.bpm) score += track.bpm <= 108 ? 3 : track.bpm > 128 ? -4 : 0;
  return score;
}

// Target BPM along the set for a brief energy arc. progress 0..1.
export function briefArcBpm(parsed, progress = 0, base = 124) {
  const p = Math.min(1, Math.max(0, progress));
  const explicit = parsed?.targetBpm || null;
  switch (parsed?.arc?.id) {
    case "slow-peak": return Math.round((explicit || base) - 22 + 30 * Math.pow(p, 1.4)); // ~102 → ~132
    case "build": return Math.round((explicit || base) - 12 + 18 * p);
    case "peak": return Math.round((explicit || base) + 6);
    case "chill": return Math.round(Math.min(explicit || 104, 108) - 4 * p);
    case "wave": return Math.round((explicit || base) + Math.sin(p * Math.PI * 3) * 10);
    case "wind-down": return Math.round((explicit || base) + 8 - 26 * Math.pow(p, 1.6));
    default: return explicit || base;
  }
}
