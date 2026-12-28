import React, { useEffect, useRef, useState } from "react";
import { Play, Pause, SkipForward, Plus, ListPlus, Radio, Waves, Sparkles, Trash2, Shuffle, PlayCircle, ArrowUp } from "lucide-react";
import { pickYtSet, YT_OCCASIONS } from "./ytCatalogue.js";
import { parseBrief } from "./brief.js";
import { parseYouTubeLinks, ytTrack, dedupeYtQueue, ytCuePoint, ytMixDecision,
  planYtTransition, ytVolumesAt, ytErrorMessage, YT_EFFECTS, YT_EFFECT_LABELS } from "./youtube.js";
import { playLayerEffect } from "./fxAudio.js";
import FxPad from "./FxPad.jsx";
import { pickShout, mashupEligible, loopRollPlan, requestSlotIndex, requestReason } from "./crowd.js";

const fmt = (s = 0) => Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00";

// Load the official IFrame API once.
let apiPromise = null;
function loadYtApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) apiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  });
  return apiPromise;
}
async function fetchTitle(videoId) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`);
    if (!r.ok) return "";
    const j = await r.json();
    return j.title || "";
  } catch { return ""; }
}

// YouTube DJ mode: two OFFICIAL players as Deck A / Deck B, AI volume
// crossfades + cue points + layered transition effects. YouTube audio
// itself is never extracted or processed — no beatmatch/EQ/echo on it.
export default function YouTubeDj({ mixMode, mixAfter, crossfade, mode, mood, brief,
  volume, autoMix, effectsEnabled, notify, onReason, active,
  crowdHeat = 55, voiceShouts = true, shoutFreq = 35, mashupMode = true,
  loopRoll = false, romantic = false }) {
  const [ytBrief, setYtBrief] = useState("");
  const [pickInfo, setPickInfo] = useState(null); // {label, chips, note, artistNote, matched}
  const pickSeedRef = useRef(1);
  const [input, setInput] = useState("");
  const [requestInput, setRequestInput] = useState("");
  const [requestedIds, setRequestedIds] = useState([]);
  const lastShoutRef = useRef(null);
  const [queue, setQueue] = useState([]);       // upcoming ytTrack items
  const [current, setCurrent] = useState(null); // now playing item
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("Tell your DJ the occasion — haldi, mehendi, sangeet — AI picks the songs and mixes.");
  const [liveFx, setLiveFx] = useState({ effect: null, crossfadePct: null, nextMixIn: null, state: "", elapsed: 0, duration: 0, volA: 0, volB: 0, cue: 0 });
  const playersRef = useRef({ A: null, B: null });
  const liveDeckRef = useRef("A");
  const queueRef = useRef(queue); queueRef.current = queue;
  const currentRef = useRef(current); currentRef.current = current;
  const playingRef = useRef(playing); playingRef.current = playing;
  const transitionRef = useRef(null);
  const cueOffsetRef = useRef(0);
  const setPosRef = useRef(0);
  const prevEffectRef = useRef(null);
  const prevStrategyRef = useRef(null);
  const prevCueStrategyRef = useRef(null);
  const stallRef = useRef({ since: null, warned: false });
  const propsRef = useRef({});
  const ytParsed = parseBrief(ytBrief);
  const effMood = pickInfo?.mood || ytParsed.moodHint || mood;
  const effMode = pickInfo?.mode || ytParsed.modeHint || mode;
  const effRomantic = pickInfo ? ["romantic", "sufi"].includes(pickInfo.occasionId) : romantic;
  propsRef.current = { mixMode, mixAfter, crossfade, mode: effMode, mood: effMood,
    brief: ytBrief ? ytParsed : brief, volume, autoMix, effectsEnabled, crowdHeat,
    voiceShouts, shoutFreq, mashupMode, loopRoll, romantic: effRomantic };
  const reason = (msg) => { if (onReason) onReason(msg); };

  // Create both players when the mode is first opened. Players stay
  // visible (YouTube terms) at modest size.
  useEffect(() => {
    if (!active || playersRef.current.A) return;
    let cancelled = false;
    loadYtApi().then((YT) => {
      if (cancelled) return;
      const mk = (deck, elId) => new YT.Player(elId, {
        width: "100%", height: "180",
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: (e) => { e.target.setVolume(0); if (deck === "B") setReady(true); },
          onError: (e) => handlePlayerError(deck, e.data),
          onStateChange: (e) => handleState(deck, e.data)
        }
      });
      playersRef.current.A = mk("A", "yt-deck-a");
      playersRef.current.B = mk("B", "yt-deck-b");
    });
    return () => { cancelled = true; };
  }, [active]);

  // Pause YouTube when leaving the mode.
  useEffect(() => {
    if (!active && playingRef.current) {
      Object.values(playersRef.current).forEach(p => { try { p?.pauseVideo(); } catch {} });
      setPlaying(false);
    }
  }, [active]);

  function handlePlayerError(deck, code) {
    const msg = ytErrorMessage(code);
    notify(msg);
    reason(`AI: ${msg}`);
    if (deck === liveDeckRef.current && !transitionRef.current) {
      // Skip the broken track, keep the set alive.
      const [next, ...rest] = queueRef.current;
      if (next) { setQueue(rest); startTrack(next, deck); }
      else { setPlaying(false); setStatus("Queue finished."); }
    }
  }
  function handleState(deck, state) {
    // 0 ended, 1 playing, 2 paused, 3 buffering
    if (deck !== liveDeckRef.current) return;
    if (state === 0 && !transitionRef.current) advance(false);
    if (state === 1) { stallRef.current = { since: null, warned: false }; }
  }

  async function addLinks() {
    const parsed = parseYouTubeLinks(input);
    if (!parsed.length) { notify("Paste a valid YouTube playlist or video link."); return; }
    setInput("");
    let added = [];
    for (const p of parsed) {
      if (p.playlistId) {
        const ids = await expandPlaylist(p.playlistId);
        added.push(...ids.map(id => ytTrack(id)));
        if (!ids.length) notify("Couldn't read that playlist — is it public?");
      }
      if (p.videoId) added.push(ytTrack(p.videoId));
    }
    added = dedupeYtQueue(added).filter(t => t.videoId !== currentRef.current?.videoId
      && !queueRef.current.some(q => q.videoId === t.videoId));
    if (!added.length) { notify("Those songs are already in your set."); return; }
    setQueue(q => dedupeYtQueue([...q, ...added]));
    setStatus(`${added.length} YouTube song${added.length > 1 ? "s" : ""} added to your set.`);
    // Fill in titles in the background (oEmbed), keep queue order.
    added.forEach(async (t) => {
      const title = await fetchTitle(t.videoId);
      if (title) setQueue(q => q.map(x => x.videoId === t.videoId ? { ...x, title } : x));
    });
  }
  async function addRequest() {
    const parsed = parseYouTubeLinks(requestInput).filter(x => x.videoId);
    if (!parsed.length) { notify("Paste a YouTube video link for the request."); return; }
    setRequestInput("");
    const track = ytTrack(parsed[0].videoId);
    const title = await fetchTitle(track.videoId);
    if (title) track.title = title;
    setQueue(q => { const rest = q.filter(x => x.id !== track.id);
      rest.splice(requestSlotIndex({ heat: propsRef.current.crowdHeat, queueLength: rest.length }), 0, track);
      return rest; });
    setRequestedIds(old => old.includes(track.id) ? old : [...old, track.id]);
    reason(requestReason(propsRef.current.crowdHeat));
    notify(`Request queued: "${track.title}"`);
  }
  // AI song picking: brief -> occasion catalogue -> arc-ordered queue.
  function aiPick(text, seed = pickSeedRef.current) {
    const pick = pickYtSet(text, { seed, count: 12 });
    if (!pick.tracks.length) { notify("Catalogue empty for that occasion — paste links below."); return; }
    setPickInfo({ label: pick.occasion.label, occasionId: pick.occasion.id,
      mood: pick.occasion.mood, mode: pick.occasion.mode,
      chips: pick.chips, note: pick.note, artistNote: pick.artistNote, matched: pick.matched });
    setQueue(pick.tracks.filter(t => t.videoId !== currentRef.current?.videoId));
    setStatus(pick.note);
    reason(`AI: got it — ${pick.occasion.label}. I picked ${pick.tracks.length} songs and ordered them soft-to-peak. Press START AI MIXING, or tap any song to play it next.`);
    setTimeout(preloadNext, 50);
  }
  function shufflePick() {
    pickSeedRef.current += 1;
    aiPick(ytBrief || pickInfo?.label || "party", pickSeedRef.current);
  }
  function startMixing() {
    if (playingRef.current) return;
    if (currentRef.current) { playPause(); return; }
    const [next, ...rest] = queueRef.current;
    if (next) { setQueue(rest); startTrack(next); }
    else if (ytBrief) { aiPick(ytBrief); notify("AI picked your set — press START AI MIXING again."); }
    else notify("Tell your DJ the occasion first — e.g. haldi ke gaane chalao.");
  }
  function playNext(t) {
    setQueue(q => [t, ...q.filter(x => x.id !== t.id)]);
    notify(`Play next: ${t.title}`);
    setTimeout(preloadNext, 50);
  }
  function playNow(t) {
    setQueue(q => q.filter(x => x.id !== t.id));
    if (playingRef.current && currentRef.current) mixInto(t);
    else startTrack(t);
  }
  // Expand a playlist using a deck player's official playlist functions.
  function expandPlaylist(playlistId) {
    return new Promise((resolve) => {
      const player = playersRef.current[liveDeckRef.current === "A" ? "B" : "A"] || playersRef.current.A;
      if (!player?.cuePlaylist) { resolve([]); return; }
      let tries = 0;
      try { player.cuePlaylist({ listType: "playlist", list: playlistId, index: 0 }); }
      catch { resolve([]); return; }
      const check = () => {
        let ids = [];
        try { ids = player.getPlaylist() || []; } catch {}
        if (ids.length) { resolve(ids); return; }
        if (++tries > 20) { resolve([]); return; }
        setTimeout(check, 300);
      };
      setTimeout(check, 400);
    });
  }

  function cueFor(track) {
    return ytCuePoint({ track, mixMode: propsRef.current.mixMode, mode: propsRef.current.mode,
      mood: propsRef.current.mood, brief: propsRef.current.brief,
      setPosition: setPosRef.current, previousCueStrategy: prevCueStrategyRef.current });
  }
  function startTrack(track, deck = liveDeckRef.current, { fromTop = true } = {}) {
    const player = playersRef.current[deck];
    if (!player?.loadVideoById) { notify("YouTube player still loading — try again in a moment."); return; }
    const cue = fromTop ? { seconds: 0, strategy: "full-start" } : cueFor(track);
    liveDeckRef.current = deck;
    cueOffsetRef.current = cue.seconds;
    prevCueStrategyRef.current = cue.strategy;
    setPosRef.current += 1;
    player.setVolume(propsRef.current.volume);
    player.loadVideoById({ videoId: track.videoId, startSeconds: cue.seconds });
    setCurrent(track); setPlaying(true);
    setLiveFx(f => ({ ...f, cue: cue.seconds, elapsed: cue.seconds }));
    setStatus(`Now playing · ${track.title}`);
    reason(cue.seconds > 0
      ? `AI: dropped in at the hook (${fmt(cue.seconds)}) — YouTube original, volume-mixed by me.`
      : "AI: playing your YouTube pick from the top.");
    preloadNext();
  }
  function preloadNext() {
    const next = queueRef.current[0];
    const idleDeck = liveDeckRef.current === "A" ? "B" : "A";
    const player = playersRef.current[idleDeck];
    if (!next || !player?.cueVideoById) return;
    const cue = cueFor(next);
    try {
      player.setVolume(0);
      player.cueVideoById({ videoId: next.videoId, startSeconds: cue.seconds });
      player.dataset = { videoId: next.videoId, cue: cue.seconds };
    } catch {}
  }
  function playPause() {
    const player = playersRef.current[liveDeckRef.current];
    if (playing) { player?.pauseVideo(); setPlaying(false); setStatus("Paused"); return; }
    if (currentRef.current) { player?.playVideo(); setPlaying(true); return; }
    const [next, ...rest] = queueRef.current;
    if (next) { setQueue(rest); startTrack(next); }
    else notify("Add YouTube songs first — paste a playlist or video links.");
  }
  function advance(forceMix) {
    const [next, ...rest] = queueRef.current;
    if (!next) { setPlaying(false); setStatus("Queue finished — add more YouTube songs."); return; }
    setQueue(rest);
    if (playingRef.current || forceMix) mixInto(next);
    else startTrack(next);
  }
  // AI transition: incoming deck cued at its hook, equal-power volume
  // crossfade + layered effect (riser/whoosh/impact/stutter/duck).
  function mixInto(next) {
    if (transitionRef.current) return;
    const p = propsRef.current;
    const fromDeck = liveDeckRef.current;
    const toDeck = fromDeck === "A" ? "B" : "A";
    const from = playersRef.current[fromDeck], to = playersRef.current[toDeck];
    if (!from || !to) return;
    const cue = cueFor(next);
    const plan = planYtTransition({ mixMode: p.mixMode, mode: p.mode, mood: p.mood,
      baseSeconds: p.crossfade, trackId: next.id, setPosition: setPosRef.current,
      previousEffect: prevEffectRef.current, effectsEnabled: p.effectsEnabled,
      masterVolume: p.volume, romantic: p.romantic });
    const mash = mashupEligible(currentRef.current, next, { enabled: p.mashupMode && !p.romantic });
    if (!p.romantic && p.voiceShouts && window.speechSynthesis) {
      const line = pickShout({ trackId: next.id, setPosition: setPosRef.current,
        frequency: p.shoutFreq / 100, enabled: true, previousShout: lastShoutRef.current });
      if (line) { lastShoutRef.current = line;
        try { const u = new SpeechSynthesisUtterance(line); u.rate = 1.05; u.volume = 0.9;
          from.setVolume(Math.round(p.volume * 0.45));
          window.speechSynthesis.speak(u);
          setTimeout(() => { if (!transitionRef.current) try { from.setVolume(p.volume); } catch {} }, 1600);
        } catch {} }
    }
    if (p.loopRoll && !p.romantic && p.mixMode !== "full") {
      // Seek-back chops: shrinking loop on the outgoing video.
      const roll = loopRollPlan({});
      reason(roll.reason);
      try { const seg = from.getCurrentTime();
        let delay = 0;
        roll.loops.forEach(loop => { delay += loop.seconds * 1000;
          setTimeout(() => { try { from.seekTo(seg, true); } catch {} }, delay); });
      } catch {}
    }
    prevEffectRef.current = plan.effect;
    prevCueStrategyRef.current = cue.strategy;
    const preloaded = to.dataset?.videoId === next.videoId;
    try {
      to.setVolume(0);
      if (preloaded && Math.abs((to.dataset.cue || 0) - cue.seconds) < 1) to.playVideo();
      else to.loadVideoById({ videoId: next.videoId, startSeconds: cue.seconds });
    } catch { startTrack(next, toDeck, { fromTop: false }); return; }
    reason(`${p.romantic ? "AI: slow romantic — long gentle crossfade, soft effect only, no shouts." : plan.reasoning}${mash.ok ? ` Mashup layer: ${mash.reason}.` : ""} Cueing "${next.title}" at ${fmt(cue.seconds)}.`);
    setLiveFx(f => ({ ...f, effect: plan.effect, crossfadePct: 0 }));
    if (plan.effect && !["stutter", "duck"].includes(plan.effect))
      playLayerEffect(plan.effect, 55);
    const startedAt = performance.now();
    transitionRef.current = { startedAt, seconds: plan.seconds };
    const tick = () => {
      const progress = (performance.now() - startedAt) / (plan.seconds * 1000);
      const vols = ytVolumesAt(progress, { effect: plan.effect, masterVolume: propsRef.current.volume, mashup: mash.ok });
      try { from.setVolume(vols.out); to.setVolume(vols.into); } catch {}
      setLiveFx(f => ({ ...f, crossfadePct: Math.min(100, progress * 100),
        volA: fromDeck === "A" ? vols.out : vols.into,
        volB: fromDeck === "B" ? vols.out : vols.into }));
      if (progress < 1) { transitionRef.current.timer = setTimeout(tick, 50); return; }
      try { from.pauseVideo(); from.setVolume(0); to.setVolume(propsRef.current.volume); } catch {}
      liveDeckRef.current = toDeck;
      cueOffsetRef.current = cue.seconds;
      setPosRef.current += 1;
      transitionRef.current = null;
      setCurrent(next); setPlaying(true);
      setLiveFx(f => ({ ...f, effect: null, crossfadePct: null, cue: cue.seconds }));
      setStatus(`Auto-mix transition · ${next.title} · cued at ${fmt(cue.seconds)}`);
      preloadNext();
    };
    tick();
  }
  // Manual FX pad volume effects over the live YouTube deck.
  function manualVolumeEffect(type, seconds) {
    const player = playersRef.current[liveDeckRef.current];
    if (!player || !playingRef.current || transitionRef.current) return;
    const master = propsRef.current.volume;
    const startedAt = performance.now();
    const tick = () => {
      if (transitionRef.current) return;
      const p = (performance.now() - startedAt) / (seconds * 1000);
      if (p >= 1) { try { player.setVolume(master); } catch {} return; }
      let v = master;
      if (type === "stutter") v = Math.floor(p * 8) % 2 === 1 ? master * 0.1 : master;
      if (type === "duck") v = master * (1 - 0.6 * Math.sin(p * Math.PI));
      try { player.setVolume(Math.round(v)); } catch {}
      setTimeout(tick, 45);
    };
    tick();
  }

  // Mix timing poll: structural Smart / Quick / Full + stall handling.
  useEffect(() => {
    const id = setInterval(() => {
      if (!active || !playingRef.current || transitionRef.current) return;
      const player = playersRef.current[liveDeckRef.current];
      const cur = currentRef.current;
      if (!player?.getCurrentTime || !cur) return;
      let state, pos, dur;
      try { state = player.getPlayerState(); pos = player.getCurrentTime() || 0; dur = player.getDuration() || cur.duration || 0; }
      catch { return; }
      if (dur && cur.duration !== Math.round(dur))
        setCurrent(c => c ? { ...c, duration: Math.round(dur) } : c);
      // Stall / ad handling: buffering or unexpected pause mid-set ->
      // hold mixing logic, resume when playing again. Premium avoids ads.
      if (state === 3 || state === 2) {
        if (!stallRef.current.since) stallRef.current.since = Date.now();
        if (Date.now() - stallRef.current.since > 4000 && !stallRef.current.warned) {
          stallRef.current.warned = true;
          reason("AI: playback stalled (ad or buffering?) — holding the mix until the song is back. YouTube Premium login avoids ads.");
          setStatus("Waiting for YouTube playback… (Premium login avoids ads)");
        }
        return;
      }
      if (state !== 1) return;
      stallRef.current = { since: null, warned: false };
      const elapsed = Math.max(0, pos - cueOffsetRef.current);
      const p = propsRef.current;
      const decision = ytMixDecision({ elapsed, duration: dur, position: pos,
        mixMode: p.mixMode, mixAfterSeconds: p.mixAfter, crossfadeSeconds: p.crossfade,
        mode: p.mode, mood: p.mood, trackId: cur.id, setPosition: setPosRef.current,
        previousStrategy: prevStrategyRef.current, crowdHeat: p.crowdHeat });
      if (decision.strategy && !["quick", "full"].includes(decision.strategy))
        prevStrategyRef.current = decision.strategy;
      setLiveFx(f => ({ ...f, nextMixIn: queueRef.current.length ? decision.nextMixIn : null,
        state: decision.strategyLabel || decision.state, elapsed: pos, duration: dur,
        volA: liveDeckRef.current === "A" ? p.volume : 0,
        volB: liveDeckRef.current === "B" ? p.volume : 0 }));
      if (p.autoMix && decision.due && queueRef.current.length) advance(true);
      else if (decision.due && !queueRef.current.length && dur && dur - pos <= 1) {
        setPlaying(false); setStatus("Queue finished — add more YouTube songs.");
      }
    }, 300);
    return () => clearInterval(id);
  }, [active]);

  const queueCues = queue.map((t, i) => ytCuePoint({ track: t, mixMode, mode: effMode, mood: effMood, brief: ytBrief ? ytParsed : brief,
    setPosition: setPosRef.current + i, previousCueStrategy: prevCueStrategyRef.current }));

  const liveDeck = liveDeckRef.current;
  const idleDeck = liveDeck === "A" ? "B" : "A";
  return <div className="yt-dj">
    <div className="yt-head">
      <span><Radio size={14}/> YOUTUBE DJ — TELL ME THE OCCASION, I PICK THE SONGS</span>
      <small>ORIGINALS · OFFICIAL PLAYER · PREMIUM LOGIN = NO ADS</small>
    </div>
    <div className="prompt-section yt-brief">
      <div className="prompt-head"><div><span className="step">♪</span><h2>Tell your DJ what to play</h2></div><span className="ai-pill"><Sparkles size={12}/> AI SONG PICKING</span></div>
      <textarea value={ytBrief} onChange={e => setYtBrief(e.target.value)}
        placeholder="Jaise: haldi music ke song chalane hain · mehendi ke gaane · slow romantic · 90s party · sirf Punjabi"/>
      <div className="brief-understood" aria-live="polite">
        <span className="brief-understood-label"><Sparkles size={11}/> DJ UNDERSTOOD</span>
        {(pickInfo?.chips?.length ? pickInfo.chips : ytParsed.chips).length
          ? (pickInfo?.chips?.length ? pickInfo.chips : ytParsed.chips).map(c => <span className="brief-chip" key={c}>{c}</span>)
          : <span className="brief-chip brief-chip-empty">Haldi, mehendi, sangeet, baraat, romantic, 90s, gym, birthday, sufi, road trip…</span>}
      </div>
      <div className="yt-occasion-chips">
        {YT_OCCASIONS.map(o =>
          <button key={o.id} className={`chip ${pickInfo?.occasionId === o.id ? "active" : ""}`}
            onClick={() => { setYtBrief(o.label); pickSeedRef.current += 1; aiPick(o.label, pickSeedRef.current); }}>{o.label}</button>)}
      </div>
      <div className="prompt-bottom">
        <span>{pickInfo ? pickInfo.note : "AI picks from a curated YouTube catalogue per occasion and orders soft → peak. You can change any song below."}
          {pickInfo?.artistNote ? ` ${pickInfo.artistNote}` : ""}</span>
        <span className="yt-pick-actions">
          <button className="primary-btn" onClick={() => { pickSeedRef.current += 1; aiPick(ytBrief, pickSeedRef.current); }}>
            <Sparkles size={16}/> AI PICK MY SONGS</button>
          <button className="primary-btn yt-shuffle" onClick={shufflePick} disabled={!queue.length && !current}>
            <Shuffle size={15}/> SHUFFLE SET</button>
          <button className="primary-btn yt-start" onClick={startMixing}>
            <Play size={16}/> START AI MIXING</button>
        </span>
      </div>
    </div>
    <details className="yt-paste">
      <summary>Or paste your own YouTube playlist / video links</summary>
      <div className="sc-input-row">
        <input value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") addLinks(); }}
          placeholder="Paste a YouTube playlist URL or video links (one or many)"/>
        <button onClick={addLinks}><Plus size={13}/> ADD</button>
      </div>
      <div className="sc-input-row yt-request">
        <input value={requestInput} onChange={e => setRequestInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") addRequest(); }}
          placeholder="Request line — paste a YouTube song link, AI slots it at the right moment"/>
        <button onClick={addRequest}>REQUEST</button>
      </div>
    </details>
    <p className="yt-note">Songs play in YouTube's official players below (log in with YouTube Premium in this browser to avoid ads). AI cues each next song at its hook and volume-crossfades with layered effects — no beatmatch/EQ on YouTube audio itself.</p>
    <div className="yt-decks">
      {["A", "B"].map(deck =>
        <div key={deck} className={`yt-deck ${liveDeckRef.current === deck && playing ? "live" : ""}`}>
          <div className="yt-deck-label">DECK {deck}
            {liveDeck === deck && current ? ` · ▶ ${current.title}` : ""}
            {idleDeck === deck && queue[0] ? ` · NEXT: ${queue[0].title}` : ""}</div>
          <div id={`yt-deck-${deck.toLowerCase()}`} className="yt-player"/>
          <div className="yt-deck-vol">VOL {deck === "A" ? liveFx.volA : liveFx.volB}%{liveDeckRef.current === deck && liveFx.cue > 0 ? ` · CUE ${fmt(liveFx.cue)}` : ""}</div>
        </div>)}
    </div>
    <div className="transport yt-transport">
      <button className="play-btn" onClick={playPause} disabled={!ready && !current}>
        {playing ? <Pause size={22} fill="currentColor"/> : <Play size={22} fill="currentColor"/>}
      </button>
      <button className="transport-btn" onClick={() => advance(true)} disabled={!queue.length} title="Skip to mix — AI transitions now">
        <SkipForward size={18}/>
      </button>
      <span className="yt-now">{current ? `${current.title} · ${fmt(liveFx.elapsed)} / ${liveFx.duration ? fmt(liveFx.duration) : "--:--"}` : ready ? "Add songs, then press play." : "Loading YouTube players…"}</span>
      <span className="yt-status">{status}</span>
    </div>
    <div className="fx-panel yt-fx">
      <div className="fx-head"><span><Waves size={13}/> LIVE FX — YOUTUBE MIX</span>
        <span>{mixMode === "smart" && playing ? `AI deciding… est. mix in ${liveFx.nextMixIn ?? "—"}s (structural)`
          : mixMode === "quick" && liveFx.nextMixIn !== null ? `next mix in ${liveFx.nextMixIn}s` : ""}</span></div>
      <div className="fx-crossfade">
        <span>{liveFx.crossfadePct !== null ? `CROSSFADING${liveFx.effect ? ` · ${YT_EFFECT_LABELS[liveFx.effect]}` : ""}` : "CROSSFADE"}</span>
        <span className="fx-bar"><i style={{ width: `${liveFx.crossfadePct || 0}%` }}/></span>
        <span>{liveFx.crossfadePct !== null ? `${Math.round(liveFx.crossfadePct)}%` : "idle"}</span>
      </div>
      <div className="fx-badges">
        {YT_EFFECTS.map(e =>
          <span key={e} className={liveFx.effect === e ? "on" : ""}>{YT_EFFECT_LABELS[e]}</span>)}
        <span className="on">{mixMode === "smart" ? `SMART MIX${liveFx.state ? ` · ${String(liveFx.state).toUpperCase()}` : ""}`
          : mixMode === "quick" ? `QUICK MIX ~${mixAfter}s` : "FULL SONGS"}</span>
        <span className={effectsEnabled ? "on" : ""}>AI EFFECTS {effectsEnabled ? "ON" : "OFF"}</span>
      </div>
    </div>
    <FxPad onVolumeEffect={manualVolumeEffect}
      onTrigger={(pad) => reason(`AI: you fired ${pad.label} — nice.`)} />
    <div className="queue-block yt-playlist">
      <div className="queue-title"><span><ListPlus size={14}/> AI PLAYLIST{pickInfo ? ` · ${pickInfo.label.toUpperCase()}` : ""} — TAP TO CHOOSE</span><b>{(current ? 1 : 0) + queue.length}</b></div>
      {current &&
        <div className="queue-row yt-song-row current-track">
          {current.thumbnail && <img className="track-art" src={current.thumbnail} alt="" loading="lazy"/>}
          <span className="source-badge cue-badge">DECK {liveDeck} ▶</span>
          <span className="queue-title-text">{current.title}<small className="yt-song-artist"> {current.artist}{current.energy ? ` · energy ${current.energy}/5` : ""}</small></span>
          {liveFx.cue > 0 && <span className="source-badge cue-badge">CUE {fmt(liveFx.cue)}</span>}
        </div>}
      {queue.map((t, i) =>
        <div className="queue-row yt-song-row" key={t.id}>
          {t.thumbnail && <img className="track-art" src={t.thumbnail} alt="" loading="lazy"/>}
          <span>{String(i + 1).padStart(2, "0")}</span>
          {i === 0 && <span className="source-badge cue-badge">DECK {idleDeck} NEXT</span>}
          <span className="queue-title-text">{t.title}
            <small className="yt-song-artist"> {t.artist}{t.energy ? ` · energy ${t.energy}/5` : ""}</small></span>
          {requestedIds.includes(t.id) && <span className="source-badge cue-badge">REQUEST</span>}
          {queueCues[i]?.seconds > 0 && <span className="source-badge cue-badge">CUE {fmt(queueCues[i].seconds)}</span>}
          <span className="fav-actions yt-song-actions">
            <button onClick={() => playNow(t)} title="AI mixes into this song now"><PlayCircle size={12}/> PLAY NOW</button>
            <button onClick={() => playNext(t)} title="Play right after the current song"><ArrowUp size={12}/> PLAY NEXT</button>
            <button className="yt-remove" title="Remove from set"
              onClick={() => setQueue(q => q.filter(x => x.id !== t.id))}><Trash2 size={12}/></button>
          </span>
        </div>)}
      {!queue.length && !current && <small><Sparkles size={11}/> Tell your DJ above — “haldi ke gaane chalao” — and the AI playlist appears here.</small>}
    </div>
  </div>;
}
