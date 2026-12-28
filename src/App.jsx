import React, { useEffect, useMemo, useRef, useState } from "react";
import { sourceTracks, searchAllSources } from "./sources.js";
import { insertNext, appendToQueue, isInSet, pickReasoning } from "./queueOps.js";
import { pickNextTrack, planCrossfade, shouldFastMix, planFastTransition, smartMixDecision, planSmartTransition, defaultMixMode } from "./aiDj.js";
import { clampSeekTarget, endSeekTarget, seekPlan } from "./seek.js";
import { cuePoint, playedElapsed, effectiveDuration } from "./cue.js";
import { sequenceTracks } from "./setSequencer.js";
import { parseBrief, applyBriefToSelection } from "./brief.js";
import YouTubeDj from "./YouTubeDj.jsx";
import FxPad from "./FxPad.jsx";
import { applyCrowdFeedback, crowdState, pickShout, mashupEligible, loopRollPlan,
  requestSlotIndex, requestReason, isRomantic } from "./crowd.js";
import {
  AudioLines, Play, Pause, SkipForward, SkipBack, Search, SlidersHorizontal,
  Sparkles, Headphones, Radio, Music2, Volume2, Waves, Disc3, Heart, Plus, X,
  ChevronDown, Shuffle, Repeat2, Settings2, Clock3, Languages, Zap, Check, Info, ListPlus, PlayCircle, FastForward
} from "lucide-react";

const DJS = [
  { id:"desi", name:"DESI MAINSTAGE", region:"INDIA", style:"Bollywood × EDM", desc:"Big hooks, desi percussion and festival drops.", color:"#ff7a45", tag:"Crowd starter" },
  { id:"mashup", name:"MASHUP ARCHITECT", region:"INDIA", style:"Commercial mashups", desc:"Familiar choruses, quick blends and playful edits.", color:"#f6c85f", tag:"Sing-along" },
  { id:"punjabi", name:"PUNJAB CLUB", region:"INDIA", style:"Punjabi × Hip-hop", desc:"Heavy low end, dhol energy and confident switches.", color:"#d78cff", tag:"High energy" },
  { id:"progressive", name:"AFTERGLOW", region:"GLOBAL", style:"Progressive house", desc:"Long blends, melodic lifts and patient build-ups.", color:"#5dcebb", tag:"Journey" },
  { id:"festival", name:"PEAK HOUR", region:"GLOBAL", style:"Festival EDM", desc:"Big-room momentum, tension and release.", color:"#78a9ff", tag:"Festival" },
  { id:"melodic", name:"NIGHT SIGNAL", region:"GLOBAL", style:"Melodic electronic", desc:"Atmospheric textures and emotional transitions.", color:"#c49aff", tag:"Late night" }
];

const GENRES = ["Bollywood","Punjabi","EDM","House","Deep House","Tech House","Progressive House","Trance","Hip-Hop","R&B","Afrobeat","Commercial Pop","Retro Bollywood","Sufi","Desi Fusion","International Hits"];
const LANGS = ["Hindi","English","Punjabi","Urdu","Arabic","Spanish","French","Tamil","Telugu","Multilingual"];
const MOODS = ["Feel-good","Romantic","Nostalgic","High energy","Dark & driving","Feel-good wedding"];
const MODES = ["Chill","Party","Festival"];

function fmtTime(s=0) {
  if (!Number.isFinite(s)) return "0:00";
  return `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`;
}


export default function App() {
  const [tracks,setTracks] = useState([]);
  const [selectedDj,setSelectedDj] = useState("desi");
  const [genres,setGenres] = useState(["Bollywood","Punjabi","EDM"]);
  const [langs,setLangs] = useState(["Hindi","Punjabi","English"]);
  const [mood,setMood] = useState("High energy");
  const [mode,setMode] = useState("Party");
  const [duration,setDuration] = useState("45");
  const [brief,setBrief] = useState("Build a Bollywood and Punjabi party set that starts strong and keeps getting bigger.");
  const [queue,setQueue] = useState([]);
  const [active,setActive] = useState(null);
  const [playing,setPlaying] = useState(false);
  const [autoMix,setAutoMix] = useState(true);
  const [crossfade,setCrossfade] = useState(8);
  const [beatSync,setBeatSync] = useState(true);
  const [bass,setBass] = useState(50);
  const [treble,setTreble] = useState(50);
  const [filter,setFilter] = useState(100);
  const [echo,setEcho] = useState(0);
  const [reverb,setReverb] = useState(0);
  const [mixMode,setMixMode] = useState(defaultMixMode()); // smart (default) | quick | full
  const [mixAfter,setMixAfter] = useState(45);
  const [deckTracks,setDeckTracks] = useState({A:null,B:null});
  const [deckCues,setDeckCues] = useState({A:0,B:0}); // cue point (s) each deck was dropped at
  const [lastCueStrategy,setLastCueStrategy] = useState(null);
  const [transition,setTransition] = useState(null);
  const [fxLive,setFxLive] = useState({beat:-1,beatPulse:0,barsPlayed:0,nextMixIn:null,mixState:null,mixReason:"",elapsed:0,trackDuration:0,levelA:0,levelB:0,gainA:1,gainB:0,rateA:1,rateB:1,filterA:22000,filterB:22000,echoWet:0,reverbWet:0,crossfadePct:null});
  const [volume,setVolume] = useState(82);
  const [scrub,setScrub] = useState(null); // seconds while dragging the seek bar
  const [status,setStatus] = useState("Sourcing tracks from Audius…");
  const [loading,setLoading] = useState(false);
  const [search,setSearch] = useState("");
  const [favQuery,setFavQuery] = useState("");
  const [favResults,setFavResults] = useState([]);
  const [favSearching,setFavSearching] = useState(false);
  const [favError,setFavError] = useState("");
  const [favSearched,setFavSearched] = useState(false);
  const [soundCloudInput,setSoundCloudInput] = useState("https://soundcloud.com/aarush-ram/sets/bollywood-party-hits-party");
  const [soundCloudEmbed,setSoundCloudEmbed] = useState("");
  const [showSettings,setShowSettings] = useState(false);
  const [sourceMode,setSourceMode] = useState("remix"); // remix | youtube
  const [ytOpened,setYtOpened] = useState(false);
  const [aiEffects,setAiEffects] = useState(true);
  const [crowdHeat,setCrowdHeat] = useState(55);
  const [voiceShouts,setVoiceShouts] = useState(true);
  const [shoutFreq,setShoutFreq] = useState(35);
  const [mashupMode,setMashupMode] = useState(true);
  const [loopRoll,setLoopRoll] = useState(false);
  const [requestedIds,setRequestedIds] = useState([]);
  const [toast,setToast] = useState("");
  const [aiReason,setAiReason] = useState("AI brain ready — generate a set and I will mix it hands-free.");
  const playedRef = useRef([]);
  const audioRef = useRef(null);
  const nextAudioRef = useRef(null);
  const ctxRef = useRef(null);
  const nodesRef = useRef({});
    const fadeTimer = useRef(null);
  const activeRef = useRef(active);
  const queueRef = useRef(queue);
  const tracksRef = useRef(tracks);
  const fadeStartedRef = useRef(false);
  const transitionRef = useRef(null);
  const mixModeRef = useRef(mixMode); const mixAfterRef = useRef(mixAfter);
  const energyRef = useRef({trackId:null,samples:[],lastSampleAt:0,lastElapsed:0});
  const smartStateRef = useRef(null); const smartDecisionRef = useRef(null);
  const smartStrategyRef = useRef({trackId:null,strategy:null,previousStrategy:null,setPosition:0});
  const modeRef = useRef(mode); const moodRef = useRef(mood);
  const echoRef = useRef(echo); const reverbRef = useRef(reverb);
  const crossfadeRef = useRef(crossfade);
  const scrubRef = useRef(null);
  const cueOffsetRef = useRef(0); // where the live track was cued in (0 = from top)
  const lastCueStrategyRef = useRef(null);
  const preloadRef = useRef({trackId:null,cue:null,deck:null});
  useEffect(()=>{crossfadeRef.current=crossfade},[crossfade]);
  useEffect(()=>{mixModeRef.current=mixMode},[mixMode]);
  useEffect(()=>{modeRef.current=mode},[mode]);
  useEffect(()=>{moodRef.current=mood},[mood]);
  useEffect(()=>{mixAfterRef.current=mixAfter},[mixAfter]);
  useEffect(()=>{echoRef.current=echo},[echo]);
  useEffect(()=>{reverbRef.current=reverb},[reverb]);

  useEffect(()=>{activeRef.current=active},[active]);
  useEffect(()=>{queueRef.current=queue},[queue]);
  useEffect(()=>{tracksRef.current=tracks},[tracks]);
  useEffect(()=>()=>{if(fadeTimer.current)clearInterval(fadeTimer.current);},[]);
  useEffect(()=>{loadTracks();},[]);

  const briefParsed = useMemo(()=>parseBrief(brief),[brief]);
  const briefRef = useRef(briefParsed);
  const crowdRef = useRef(55); useEffect(()=>{crowdRef.current=crowdHeat},[crowdHeat]);
  const lastShoutRef = useRef(null);
  const romantic = isRomantic({ mood, brief: briefParsed, mode });
  const romanticRef = useRef(false); useEffect(()=>{romanticRef.current=romantic},[romantic]);
  function crowdFeedback(kind) {
    setCrowdHeat(h => { const next = applyCrowdFeedback(h, kind); crowdRef.current = next; return next; });
    setAiReason(kind === "hot"
      ? "AI: crowd is hot 🔥 — holding the peak longer, next one goes bigger."
      : "AI: crowd cooling 😐 — mixing sooner into a bigger anthem.");
  }
  function maybeShout(track) {
    if (romanticRef.current) return; // no shouts over slow romantic
    const line = pickShout({ trackId: track?.id || "", setPosition: playedRef.current.length,
      frequency: shoutFreq / 100, enabled: voiceShouts, previousShout: lastShoutRef.current });
    if (!line || !window.speechSynthesis) return;
    lastShoutRef.current = line;
    try {
      const u = new SpeechSynthesisUtterance(line);
      u.rate = 1.05; u.pitch = 1.1; u.volume = 0.9;
      const master = nodesRef.current.master;
      if (master && ctxRef.current) { // duck music under the shout
        const now = ctxRef.current.currentTime, base = volume / 100;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(base, now);
        master.gain.linearRampToValueAtTime(base * 0.45, now + 0.15);
        master.gain.linearRampToValueAtTime(base, now + 1.6);
      }
      window.speechSynthesis.speak(u);
    } catch {}
  }
  useEffect(()=>{briefRef.current=briefParsed},[briefParsed]);
  const dj = DJS.find(d=>d.id===selectedDj) || DJS[0];
  const current = tracks.find(t=>t.id===active) || null;
  const filteredTracks = useMemo(()=>tracks.filter(t=>
    `${t.title} ${t.artist} ${t.genre} ${t.language}`.toLowerCase().includes(search.toLowerCase())
  ),[tracks,search]);

  function notify(msg) { setToast(msg); window.clearTimeout(notify.timer); notify.timer=window.setTimeout(()=>setToast(""),2600); }
  function toggleChoice(list,setList,value) { setList(old=>old.includes(value)?old.filter(x=>x!==value):[...old,value]); }

  async function ensureAudio() {
    if (!ctxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error("Web Audio is not supported in this browser.");
      const ctx = new Ctx();
      const a = audioRef.current, b = nextAudioRef.current;
      const sourceA=ctx.createMediaElementSource(a), sourceB=ctx.createMediaElementSource(b);
      const gainA=ctx.createGain(), gainB=ctx.createGain(), master=ctx.createGain();
      const low=ctx.createBiquadFilter(), high=ctx.createBiquadFilter(), lowpass=ctx.createBiquadFilter();
      const delay=ctx.createDelay(1), feedback=ctx.createGain(), wet=ctx.createGain(), dry=ctx.createGain();
      const filterA=ctx.createBiquadFilter(), filterB=ctx.createBiquadFilter();
      const analyserA=ctx.createAnalyser(), analyserB=ctx.createAnalyser();
      analyserA.fftSize=256; analyserB.fftSize=256;
      const convolver=ctx.createConvolver(), reverbWet=ctx.createGain();
      const irLen=ctx.sampleRate*1.8, ir=ctx.createBuffer(2,irLen,ctx.sampleRate);
      for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<irLen;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/irLen,2.6);}
      convolver.buffer=ir; reverbWet.gain.value=0;
      low.type="lowshelf"; low.frequency.value=180; high.type="highshelf"; high.frequency.value=4500;
      lowpass.type="lowpass"; lowpass.frequency.value=22000; delay.delayTime.value=.28; feedback.gain.value=.18;
      filterA.type="lowpass"; filterA.frequency.value=22000; filterB.type="lowpass"; filterB.frequency.value=22000;
      wet.gain.value=0; dry.gain.value=1;
      sourceA.connect(gainA); sourceB.connect(gainB);
      gainA.connect(filterA); gainB.connect(filterB);
      gainA.connect(analyserA); gainB.connect(analyserB);
      filterA.connect(low); filterB.connect(low);
      low.connect(high); high.connect(lowpass);
      lowpass.connect(dry); lowpass.connect(delay); delay.connect(feedback); feedback.connect(delay); delay.connect(wet);
      lowpass.connect(convolver); convolver.connect(reverbWet);
      dry.connect(master); wet.connect(master); reverbWet.connect(master); master.connect(ctx.destination);
      gainA.gain.value=1; gainB.gain.value=0; master.gain.value=volume/100;
      ctxRef.current=ctx; nodesRef.current={gainA,gainB,master,sourceA,sourceB,low,high,lowpass,delay,wet,dry,filterA,filterB,analyserA,analyserB,reverbWet,activeDeck:"A"};
    }
    if (ctxRef.current.state==="suspended") await ctxRef.current.resume();
  }
  function setMasterVolume(v) {
    setVolume(v);
    if(nodesRef.current.master) nodesRef.current.master.gain.setTargetAtTime(v/100,ctxRef.current.currentTime,.03);
  }
  function updateFx(name, value) {
    const n=nodesRef.current; if(!ctxRef.current) return;
    const map={bass:[-12,12],treble:[-12,12],filter:[300,22000],echo:[0,.42],reverb:[0,.5]};
    const [min,max]=map[name] || [0,1]; const v=min+(max-min)*value/100;
    const target=name==="bass"?n.low:name==="treble"?n.high:name==="filter"?n.lowpass:name==="echo"?n.wet:name==="reverb"?n.reverbWet:null;
    const param=name==="filter"?"frequency":"gain";
    if(target) target[param].setTargetAtTime(v,ctxRef.current.currentTime,.04);
  }
  function deckFor(audio) { return audio===audioRef.current ? "A" : "B"; }
  async function playTrack(track, reset=true) {
    if(!track) return;
    try {
      await ensureAudio();
      const a=audioRef.current, b=nextAudioRef.current;
      const activeDeck=nodesRef.current.activeDeck;
      const target = activeDeck==="A" ? a : b;
      const otherGain = activeDeck==="A" ? nodesRef.current.gainB : nodesRef.current.gainA;
      const targetGain = activeDeck==="A" ? nodesRef.current.gainA : nodesRef.current.gainB;
      if (reset) target.currentTime=0;
      target.playbackRate=1;
      target.src=track.url;
      target.load();
      targetGain.gain.cancelScheduledValues(ctxRef.current.currentTime);
      otherGain.gain.cancelScheduledValues(ctxRef.current.currentTime);
      targetGain.gain.setValueAtTime(1,ctxRef.current.currentTime);
      otherGain.gain.setValueAtTime(0,ctxRef.current.currentTime);
      await target.play();
      setDeckTracks(d=>({...d,[activeDeck]:track.id}));
      cueOffsetRef.current=0; setDeckCues(d=>({...d,[activeDeck]:0})); preloadRef.current={trackId:null,cue:null,deck:null};
      [nodesRef.current.filterA,nodesRef.current.filterB].forEach(f=>{if(f)f.frequency.setTargetAtTime(22000,ctxRef.current.currentTime,.05);});
      playedRef.current=[...playedRef.current.filter(id=>id!==track.id),track.id]; setActive(track.id); setPlaying(true); setScrub(null); scrubRef.current=null;
      setFxLive(f=>({...f,elapsed:0,trackDuration:track.duration||0,nextMixIn:null})); setStatus(`Now mixing · ${track.title}`);
      fadeStartedRef.current=false; energyRef.current={trackId:track.id,samples:[],lastSampleAt:0,lastElapsed:0}; smartStateRef.current=null;
    } catch(e) { setStatus(e.message || "Could not start playback"); notify("Tap play again to allow audio playback."); }
  }
  function stopAll() {
    [audioRef.current,nextAudioRef.current].forEach(a=>{a.pause();});
    setPlaying(false); setStatus("Paused");
    if(fadeTimer.current)clearInterval(fadeTimer.current);
  }
  function nextTrack() {
    const q=queueRef.current;
    if(!q.length){setStatus("Queue finished — add more tracks.");setPlaying(false);return;}
    const [id,...rest]=q; setQueue(rest);
    const t=tracksRef.current.find(x=>x.id===id);
    if(t) playTrack(t);
  }
  function previousTrack() {
    const live=nodesRef.current.activeDeck==="A"?audioRef.current:nextAudioRef.current;
    if(live.currentTime>4){live.currentTime=0;return;}
    const idx=queueRef.current.length ? 0 : -1;
    if(idx>=0){const t=tracksRef.current.find(x=>x.id===queueRef.current[idx]); if(t)playTrack(t);}
    else if(current)playTrack(current);
  }


  // Smart strategy context: stable per track (seeded in aiDj.js), varied
  // track to track, never repeating the previous track's move.
  function smartContext(track) {
    const ref = smartStrategyRef.current;
    if (track && ref.trackId !== track.id) {
      smartStrategyRef.current = { trackId: track.id, strategy: null,
        previousStrategy: ref.strategy, setPosition: playedRef.current.length };
    }
    const r = smartStrategyRef.current;
    return { trackId: track?.id || "", setPosition: r.setPosition,
      previousStrategy: r.previousStrategy, strategy: r.strategy };
  }
  function recordSmartDecision(track, decision) {
    if (track && decision?.strategy && smartStrategyRef.current.trackId === track.id)
      smartStrategyRef.current.strategy = decision.strategy;
    smartDecisionRef.current = decision;
    return decision;
  }
  function liveElement() {
    return nodesRef.current.activeDeck==="B" ? nextAudioRef.current : audioRef.current;
  }
  function seekBlocked() {
    if (transitionRef.current || fadeStartedRef.current) { notify("Mix in progress — seek again once the transition lands."); return true; }
    return false;
  }
  // Cue point for an incoming track: land on its hook/drop like a real
  // DJ instead of starting from 0:00 (Full Songs mode cues the top).
  function cueFor(track, { setPosition = playedRef.current.length, previousCueStrategy = lastCueStrategyRef.current } = {}) {
    return cuePoint({ track, mixMode: mixModeRef.current, mode: modeRef.current, mood: moodRef.current,
      brief: briefRef.current, setPosition, previousCueStrategy,
      strategy: romanticRef.current ? "gentle-start" : null });
  }
  // Seek an incoming (idle) deck to its cue point and wait until it is
  // actually there. Streams that cannot seek fall back to the top.
  function cueIncoming(el, cueSeconds) {
    if (!cueSeconds || cueSeconds <= 0) return Promise.resolve({ ok:true, seconds:0 });
    return new Promise((resolve)=>{
      let done=false;
      const finish=(ok)=>{ if(done) return; done=true; cleanup();
        if(!ok){ try{ el.currentTime=0; }catch(e){} }
        resolve({ ok, seconds: ok ? cueSeconds : 0 }); };
      const timer=setTimeout(()=>finish(Math.abs((el.currentTime||0)-cueSeconds)<=2.5),1600);
      const onSeeked=()=>{ if(Math.abs((el.currentTime||0)-cueSeconds)<=2.5) finish(true); };
      const onMeta=()=>{ try{ el.currentTime=cueSeconds; }catch(e){ finish(false); } };
      const cleanup=()=>{ clearTimeout(timer); el.removeEventListener("seeked",onSeeked); el.removeEventListener("loadedmetadata",onMeta); };
      el.addEventListener("seeked",onSeeked);
      if (Math.abs((el.currentTime||0)-cueSeconds)<=0.75 && el.readyState>=2) finish(true);
      else if (el.readyState>=1) onMeta();
      else el.addEventListener("loadedmetadata",onMeta);
    });
  }
  // Preload + pre-cue the next queued track on the idle deck so the
  // transition lands on its drop with no buffering gap.
  function maybePreloadNext() {
    if (!ctxRef.current || transitionRef.current || fadeStartedRef.current || !activeRef.current) return;
    const nextId=queueRef.current[0]; if(!nextId) return;
    const next=tracksRef.current.find(t=>t.id===nextId); if(!next) return;
    const idleDeck=nodesRef.current.activeDeck==="A"?"B":"A";
    const el=idleDeck==="A"?audioRef.current:nextAudioRef.current;
    if(!el) return;
    const cue=cueFor(next);
    const pre=preloadRef.current;
    if (pre.trackId===next.id && pre.deck===idleDeck && Math.abs((pre.cue||0)-cue.seconds)<0.6) return;
    preloadRef.current={trackId:next.id,cue:cue.seconds,deck:idleDeck};
    if (el.dataset.trackId!==next.id) { el.dataset.trackId=next.id; el.src=next.url; el.load(); }
    el.playbackRate=1;
    setDeckTracks(d=>({...d,[idleDeck]:next.id}));
    setDeckCues(d=>({...d,[idleDeck]:cue.seconds}));
    cueIncoming(el,cue.seconds).then(res=>{
      if (preloadRef.current.trackId!==next.id) return;
      if (!res.ok) setDeckCues(d=>({...d,[idleDeck]:0}));
    });
  }
  // Fast-forward / scrub the now-playing deck. Beat/bar estimate and the
  // fast-mix countdown derive from currentTime, so they recompute from
  // the new position automatically; seeking past the mix point mixes now.
  function seekTo(rawTarget, { delta = null } = {}) {
    const track = tracksRef.current.find(t=>t.id===activeRef.current);
    const live = liveElement();
    if (!track || !live || !live.src) { notify("Nothing playing to seek in yet."); return; }
    if (seekBlocked()) return;
    const duration = Number.isFinite(live.duration) && live.duration>0 ? live.duration : (track.duration||0);
    const before = live.currentTime || 0;
    const target = clampSeekTarget({ currentTime: before, delta: delta ?? 0, target: delta===null ? rawTarget : null, duration });
    try { live.currentTime = target; } catch(e) { notify("This stream can't seek yet — try again in a moment."); return; }
    setScrub(null);
    if (target < cueOffsetRef.current) cueOffsetRef.current = target; // rewound before the cue: played clock restarts here
    const played = playedElapsed(target, cueOffsetRef.current);
    energyRef.current={trackId:track.id,samples:[],lastSampleAt:0,lastElapsed:played}; smartStateRef.current=null;
    const plan = seekPlan({ elapsed: played, duration: effectiveDuration(duration, cueOffsetRef.current), bpm: track.bpm, mixMode: mixModeRef.current, mode: modeRef.current, mood: moodRef.current, mixAfterSeconds: mixAfterRef.current, crossfadeSeconds: crossfadeRef.current, ...smartContext(track), brief: briefRef.current });
    setFxLive(f=>({...f,elapsed:target,trackDuration:duration,nextMixIn:playing?plan.nextMixIn:null,
      beat:track.bpm?Math.floor(target*track.bpm/60)%4:-1, barsPlayed:track.bpm?Math.floor(target*track.bpm/60/4):0}));
    const verb = target > before+1 ? "fast-forwarded" : target < before-1 ? "rewound" : "jumped";
    if (plan.mixDue && playing && queueRef.current.length && autoMix) {
      setAiReason(`AI: you ${verb} past the mix point — mixing into the next track now.`);
      startAutoFade(mixModeRef.current);
    } else if (plan.mixDue && playing && queueRef.current.length) {
      setAiReason(`AI: you ${verb} to ${fmtTime(target)} — past the mix point, hit Skip to mix when ready (Auto Mix is off).`);
    } else if (plan.nextMixIn !== null && playing && queueRef.current.length) {
      setAiReason(`AI: you ${verb} to ${fmtTime(target)} — mixing in ${plan.nextMixIn}s.`);
    } else {
      setAiReason(`AI: you ${verb} to ${fmtTime(target)}${duration?` of ${fmtTime(duration)}`:""}.`);
    }
  }
  function seekBy(seconds) { seekTo(null, { delta: seconds }); }
  // End this track now: AI fast-transition into the next queued track
  // (echo-out + filter sweep), even if Auto Mix is off. No queue: jump
  // to just before the end so the track wraps up fast.
  function skipToMix() {
    const track = tracksRef.current.find(t=>t.id===activeRef.current);
    const live = liveElement();
    if (!track || !live || !live.src) { notify("Nothing playing yet."); return; }
    if (seekBlocked()) return;
    if (!queueRef.current.length) {
      const duration = Number.isFinite(live.duration) && live.duration>0 ? live.duration : (track.duration||0);
      const target = endSeekTarget({ duration, crossfadeSeconds: crossfadeRef.current });
      if (target === null) { notify("Queue is empty and track length is still loading."); return; }
      seekTo(target);
      setAiReason("AI: ending this track — queue is empty, add tracks or generate a set to keep mixing.");
      return;
    }
    if (!playing) { nextTrack(); return; } // paused: just start the next track
    startAutoFade("quick", true);
    if (fadeStartedRef.current) setAiReason("AI: ending this track now — echoing out + filter sweep into the next track.");
  }
  // Keyboard: -> +10s, Shift+-> +30s, <- -10s (not while typing)
  useEffect(()=>{
    const onKey=(e)=>{
      const el=e.target;
      if (el && (el.tagName==="INPUT" || el.tagName==="TEXTAREA" || el.tagName==="SELECT" || el.isContentEditable)) return;
      if (!activeRef.current) return;
      if (e.key==="ArrowRight") { e.preventDefault(); seekBy(e.shiftKey?30:10); }
      else if (e.key==="ArrowLeft") { e.preventDefault(); seekBy(-10); }
    };
    window.addEventListener("keydown",onKey);
    return ()=>window.removeEventListener("keydown",onKey);
  },[playing,autoMix,mode,crossfade,beatSync,current,transition]);
  async function startAutoFade(kind=false, force=false) {
    const mixKind = kind===true ? "quick" : kind===false ? "full" : kind; // smart|quick|full
    const fast = mixKind!=="full";
    if((!autoMix && !force) || fadeStartedRef.current || !activeRef.current || !queueRef.current.length) return;
    const a=audioRef.current, b=nextAudioRef.current;
    const activeDeck=nodesRef.current.activeDeck;
    const live=activeDeck==="A"?a:b;
    const remaining=(live.duration||0)-live.currentTime;
    if(!fast && (!Number.isFinite(remaining) || remaining>crossfade+1 || remaining<0)) return;
    fadeStartedRef.current=true;
    const [nextId,...rest]=queueRef.current;
    const next=tracksRef.current.find(t=>t.id===nextId);
    if(!next) return;
    setQueue(rest);
    const target=activeDeck==="A"?b:a;
    const targetDeck=activeDeck==="A"?"B":"A";
    const targetGain=activeDeck==="A"?nodesRef.current.gainB:nodesRef.current.gainA;
    const oldGain=activeDeck==="A"?nodesRef.current.gainA:nodesRef.current.gainB;
    const activeTrack=tracksRef.current.find(t=>t.id===activeRef.current);
    // DJ cue: incoming track lands on its hook/drop, not 0:00 (Full
    // Songs cues the top). Reuse the preloaded/pre-cued idle deck when
    // it matches; otherwise load + seek now, before the fade starts.
    const cue=cuePoint({ track:next, mixMode:mixKind, mode, mood, brief:briefRef.current,
      setPosition:playedRef.current.length, previousCueStrategy:lastCueStrategyRef.current });
    const pre=preloadRef.current;
    if (!(pre.trackId===next.id && pre.deck===targetDeck && target.dataset.trackId===next.id)) {
      target.dataset.trackId=next.id; target.src=next.url; target.load();
    }
    maybeShout(next);
    const mash = mashupEligible(activeTrack, next, { enabled: mashupMode && !romanticRef.current });
    if (loopRoll && !romanticRef.current && mixKind !== "full") {
      const roll = loopRollPlan({ bpm: activeTrack?.bpm });
      if (roll) { setAiReason(roll.reason);
        const segStart = live.currentTime;
        for (const loop of roll.loops) {
          const endAt = performance.now() + loop.seconds * 1000;
          while (performance.now() < endAt) {
            if (live.currentTime > segStart + loop.seconds) { try { live.currentTime = segStart; } catch {} }
            await new Promise(r => setTimeout(r, 30));
          }
          try { live.currentTime = segStart; } catch {}
        }
      }
    }
    const cueResult=await cueIncoming(target,cue.seconds);
    const cueSeconds=cueResult.seconds;
    const barsPlayed=activeTrack?.bpm?Math.floor(playedElapsed(live.currentTime,cueOffsetRef.current)/(60/activeTrack.bpm)/4):null;
    const plan=mixKind==="smart"?planSmartTransition(activeTrack,next,{baseSeconds:crossfade,mode,mood,phase:smartDecisionRef.current?.phase,decisionReason:smartDecisionRef.current?.reason})
                   :mixKind==="quick"?planFastTransition(activeTrack,next,{baseSeconds:crossfade,mode,barsPlayed})
                   :planCrossfade(activeTrack,next,{baseSeconds:crossfade,mode});
    setAiReason(cueSeconds>0 ? `${plan.reasoning} · ${cue.reasoning.replace(/^AI: /,"")}`
      : cue.seconds>0 ? `${plan.reasoning} · AI: this stream would not seek to the cue, so the next track starts from its intro.`
      : plan.reasoning);
    target.playbackRate=beatSync && (activeTrack?.bpmConfidence||0)>=0.45 && (next.bpmConfidence||0)>=0.45 ? plan.playbackRate : 1;
    setDeckTracks(d=>({...d,[targetDeck]:next.id}));
    setDeckCues(d=>({...d,[targetDeck]:cueSeconds}));
    const tr={startedAt:performance.now(),durationMs:plan.seconds*1000,fast:mixKind==="quick",smart:mixKind==="smart",fromBpm:activeTrack?.bpm||null,toBpm:next.bpm||null};
    transitionRef.current=tr; setTransition(tr); // seek locks from here
    target.play().then(()=>{
      const now=ctxRef.current.currentTime, dur=plan.seconds;
      const n=nodesRef.current;
      targetGain.gain.cancelScheduledValues(now); oldGain.gain.cancelScheduledValues(now);
      targetGain.gain.setValueAtTime(0,now); targetGain.gain.linearRampToValueAtTime(1,now+dur);
      oldGain.gain.setValueAtTime(1,now); oldGain.gain.linearRampToValueAtTime(0,now+dur);
      if (mash.ok) { // hook layered over beat: both decks stay audible mid-blend, EQ-ish split
        targetGain.gain.setValueAtTime(0.85, now + dur * 0.35);
        targetGain.gain.linearRampToValueAtTime(1, now + dur);
        oldGain.gain.setValueAtTime(0.8, now + dur * 0.65);
        oldGain.gain.linearRampToValueAtTime(0, now + dur);
        const outF = activeDeck==="A"?n.filterA:n.filterB;
        if (outF) { outF.frequency.cancelScheduledValues(now);
          outF.frequency.setValueAtTime(900, now + dur * 0.2);
          outF.frequency.setValueAtTime(900, now + dur * 0.8); }
        setAiReason(`AI: mashup layer — ${mash.reason}.`);
      }
      if(plan.echoOut){ // AI echo-out + reverb tail + filter sweep, visible in FX panel
        n.wet.gain.cancelScheduledValues(now); n.wet.gain.setValueAtTime(Math.max(n.wet.gain.value,.32),now);
        n.wet.gain.linearRampToValueAtTime(echoRef.current/100*.42,now+dur+1.5);
        if(n.reverbWet){n.reverbWet.gain.cancelScheduledValues(now);n.reverbWet.gain.setValueAtTime(Math.max(n.reverbWet.gain.value,.3),now);
        n.reverbWet.gain.linearRampToValueAtTime(reverbRef.current/100*.5,now+dur+1.5);}
        const outFilter=activeDeck==="A"?n.filterA:n.filterB, inFilter=activeDeck==="A"?n.filterB:n.filterA;
        if(outFilter){outFilter.frequency.cancelScheduledValues(now);outFilter.frequency.setValueAtTime(22000,now);
        outFilter.frequency.exponentialRampToValueAtTime(700,now+dur);}
        if(inFilter){inFilter.frequency.cancelScheduledValues(now);inFilter.frequency.setValueAtTime(900,now);
        inFilter.frequency.exponentialRampToValueAtTime(22000,now+dur);}
      }
      tr.startedAt=performance.now(); tr.durationMs=dur*1000;
      setTimeout(()=>{
        oldGain.gain.value=0;
        [n.filterA,n.filterB].forEach(f=>{if(f)f.frequency.setTargetAtTime(22000,ctxRef.current.currentTime,.08);});
        nodesRef.current.activeDeck=targetDeck;
        cueOffsetRef.current=cueSeconds; // played clock starts at the cue
        lastCueStrategyRef.current=cue.strategy; setLastCueStrategy(cue.strategy);
        preloadRef.current={trackId:null,cue:null,deck:null};
        playedRef.current=[...playedRef.current.filter(id=>id!==next.id),next.id];
        setActive(next.id); setStatus(`Auto-mix transition · ${next.title}${cueSeconds>0?` · cued at ${fmtTime(cueSeconds)}`:""}`); fadeStartedRef.current=false;
        transitionRef.current=null; setTransition(null); energyRef.current={trackId:next.id,samples:[],lastSampleAt:0,lastElapsed:0}; smartStateRef.current=null;
      },dur*1000);
    }).catch(()=>{setQueue(q=>[next.id,...q]);fadeStartedRef.current=false;transitionRef.current=null;setTransition(null);});
  }

  useEffect(()=>{
    const a=audioRef.current;
    const tick=()=>{
      if(!a || !current) return;
      const activeDeck=nodesRef.current.activeDeck;
      const live=activeDeck==="A"?a:nextAudioRef.current;
      const curTrack=tracksRef.current.find(t=>t.id===activeRef.current);
      const liveDuration=Number.isFinite(live.duration)&&live.duration>0?live.duration:(curTrack?.duration||0);
      const played=playedElapsed(live.currentTime,cueOffsetRef.current);
      const effDuration=effectiveDuration(liveDuration,cueOffsetRef.current);
      if(autoMix && !fadeStartedRef.current && queueRef.current.length && mixModeRef.current==="quick") {
        const fastCheck=shouldFastMix({elapsed:played,duration:effDuration,bpm:curTrack?.bpm,fastMix:true,mixAfterSeconds:mixAfterRef.current,crossfadeSeconds:crossfade});
        if(fastCheck.due) { startAutoFade("quick"); return; }
      }
      if(autoMix && !fadeStartedRef.current && queueRef.current.length && mixModeRef.current==="smart") {
        const nextTrack=tracksRef.current.find(t=>t.id===queueRef.current[0]);
        const decision=recordSmartDecision(curTrack, smartMixDecision({elapsed:played,duration:effDuration,bpm:curTrack?.bpm,mode:modeRef.current,mood:moodRef.current,crossfadeSeconds:crossfade,energySamples:energyRef.current.trackId===curTrack?.id?energyRef.current.samples:[],nextBpm:nextTrack?.bpm,...smartContext(curTrack), brief: briefRef.current, crowdHeat: crowdRef.current}));
        if(decision.due) { startAutoFade("smart"); return; }
      }
      const remaining=liveDuration-live.currentTime;
      if(autoMix && liveDuration && remaining<=crossfade+1 && remaining>=-1 && !fadeStartedRef.current && queueRef.current.length)
        startAutoFade(mixModeRef.current==="full"?"full":"smart");
    };
    const onEnded=(event)=>{
      const activeElement=nodesRef.current.activeDeck==="A"?a:nextAudioRef.current;
      if(event.currentTarget===activeElement && !fadeStartedRef.current) nextTrack();
    };
    a.addEventListener("timeupdate",tick); nextAudioRef.current.addEventListener("timeupdate",tick);
    a.addEventListener("ended",onEnded); nextAudioRef.current.addEventListener("ended",onEnded);
    return ()=>{a.removeEventListener("timeupdate",tick);nextAudioRef.current.removeEventListener("timeupdate",tick);a.removeEventListener("ended",onEnded);nextAudioRef.current.removeEventListener("ended",onEnded);};
  },[current,autoMix,crossfade,mixMode,mode,mood]);

  async function loadTracks() {
    setLoading(true);
    try {
      const found = await sourceTracks({ djId:selectedDj, genres, langs, mood, mode, brief, briefParsed });
      setTracks(found);
      setStatus(`${found.length} tracks sourced (Audius · HearThis · Archive) · ${dj.name}${briefParsed.summary?` · brief: ${briefParsed.summary}`:""}`);
      return found;
    } catch(e) {
      setStatus("Could not reach music sources — check your connection and retry.");
      notify("Sourcing failed. Try Generate again.");
      return [];
    } finally { setLoading(false); }
  }
  function addToQueue(track) {
    setQueue(old=>old.includes(track.id)?old:[...old,track.id]);
    notify(`Added "${track.title}" to queue`);
  }
  // --- Search your favourite song & add it live, without stopping playback ---
  useEffect(()=>{
    const q=favQuery.trim();
    if(q.length<2){setFavResults([]);setFavSearching(false);setFavError("");setFavSearched(false);return;}
    setFavSearching(true);
    const ctrl=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const found=await searchAllSources(q,ctrl.signal);
        setFavResults(found); setFavError(""); setFavSearched(true);
      }catch(e){
        if(e.name!=="AbortError"){setFavResults([]);setFavSearched(true);
          setFavError("Search failed — check your connection and try again.");}
      }finally{ if(!ctrl.signal.aborted) setFavSearching(false); }
    },400); // debounce
    return ()=>{clearTimeout(timer);ctrl.abort();};
  },[favQuery]);
  function mergeTrack(track){
    // Make sure queue playback can resolve the searched track.
    if(!tracksRef.current.some(t=>t.id===track.id)){
      tracksRef.current=[track,...tracksRef.current];
      setTracks(old=>old.some(t=>t.id===track.id)?old:[track,...old]);
    }
  }
  function applyQueue(next){ queueRef.current=next; setQueue(next); }
  function favPlayNext(track){
    mergeTrack(track);
    if(track.id===activeRef.current){notify("That song is already playing.");return;}
    applyQueue(insertNext(queueRef.current,track.id));
    setAiReason(pickReasoning("play-next",track,current));
    notify(`"${track.title}" will play next`);
  }
  function favAddToSet(track){
    mergeTrack(track);
    if(isInSet(queueRef.current,activeRef.current,track.id)){notify(`"${track.title}" is already in your set.`);return;}
    applyQueue(appendToQueue(queueRef.current,track.id));
    setAiReason(pickReasoning("add",track,current));
    notify(`Added "${track.title}" to your set`);
  }
  function favRequest(track){
    mergeTrack(track);
    if(track.id===activeRef.current){notify("That song is already playing.");return;}
    const q=queueRef.current.filter(id=>id!==track.id);
    const idx=requestSlotIndex({heat:crowdRef.current,queueLength:q.length});
    q.splice(idx,0,track.id); applyQueue(q);
    setRequestedIds(old=>old.includes(track.id)?old:[...old,track.id]);
    setAiReason(requestReason(crowdRef.current));
    notify(`Request queued: "${track.title}"`);
  }
  function favMixNow(track){
    mergeTrack(track);
    if(track.id===activeRef.current){notify("That song is already playing.");return;}
    if(!playing || !activeRef.current){ playTrack(track); setAiReason(pickReasoning("mix-now",track,current)); return; }
    if(transitionRef.current){ favPlayNext(track); notify("Mix in progress — your pick is queued next instead."); return; }
    applyQueue(insertNext(queueRef.current,track.id));
    setAiReason(pickReasoning("mix-now",track,current));
    startAutoFade("quick",true); // AI mixes into it right away
  }
  async function generateSet() {
    const pool = await loadTracks();
    if(!pool.length){notify("No tracks found for this selection — try other genres.");return;}
    const top = pool.slice(0, 60);
    // Brief wins: its duration/mood/mode/genres override Shape-your-sound.
    const eff = applyBriefToSelection({ genres, langs, mood, mode, duration }, briefParsed);
    const setMinutes = eff.durationMinutes || Number(duration);
    if (briefParsed.summary) setAiReason(`AI: got your brief — ${briefParsed.summary}. Building your set…`);
    // AI brain sequences the set: brief energy arc, BPM/key smoothness, no repeats, artist spacing.
    const ordered = [];
    let cursor = null;
    const perTrack = mixMode==="quick" ? Math.max(25,mixAfter) : mixMode==="smart" ? 95 : 210;
    const targetGuess = Math.max(1, Math.ceil(setMinutes*60/perTrack));
    while (ordered.length < Math.min(top.length, targetGuess + 4)) {
      const prev = ordered[ordered.length-1];
      const pick = pickNextTrack(top, cursor, { mode: eff.mode, mood: eff.mood, genres: eff.genres, langs: eff.langs, mixMode, brief: briefParsed, playedIds: ordered.map(t=>t.id), recentArtists: ordered.slice(-2).map(t=>t.artist), progress: ordered.length/Math.max(1,targetGuess),
        crowdHeat, previousWasLowEnergy: !!prev && (prev.bpm||120) < 108, lastWasRecognisable: !!prev && /mashup|remix|retro|classic/i.test(`${prev.title} ${prev.sourceQuery||""}`) });
      if (!pick) break;
      ordered.push(pick.track); cursor = pick.track;
      if (ordered.length === 2) setAiReason(pick.reasoning);
    }
    if (!ordered.length) ordered.push(...sequenceTracks(top, eff.mode, briefParsed));
    const avgSeconds = mixMode==="quick" ? mixAfter+crossfade : mixMode==="smart" ? 95 : top.reduce((sum,t)=>sum+(t.duration||210),0)/Math.max(1,top.length);
    const targetCount = Math.max(1, Math.min(ordered.length, Math.ceil(setMinutes*60/Math.max(60,avgSeconds))));
    const chosen = ordered.slice(0,targetCount);
    setQueue(chosen.map(t=>t.id));
    setStatus(`${chosen.length} tracks queued · ${dj.name} · ${eff.mood} · ${eff.mode}${briefParsed.summary?` · brief: ${briefParsed.summary}`:""}`);
    notify(`Your ${eff.mode.toLowerCase()} set is ready${briefParsed.summary?` — ${briefParsed.summary}`:""}.`);
  }
  function startSet() {
    setAutoMix(true); // AI mixes hands-free; user can toggle off anytime
    if(!queue.length){if(current){playTrack(current);return;}generateSet();return;}
    const [id,...rest]=queue; setQueue(rest);
    const t=tracks.find(x=>x.id===id); if(t)playTrack(t);
  }
  // Manual FX pad volume effects over the live remix deck gains.
  function manualVolumeEffect(type, seconds) {
    const n=nodesRef.current; if(!ctxRef.current || !playing) return;
    const gain=n.activeDeck==="A"?n.gainA:n.gainB; if(!gain) return;
    const now=ctxRef.current.currentTime;
    gain.gain.cancelScheduledValues(now);
    if(type==="stutter"){
      const steps=8, step=seconds/steps;
      for(let i=0;i<steps;i++) gain.gain.setValueAtTime(i%2?0.08:1, now+i*step);
      gain.gain.setValueAtTime(1, now+seconds);
    } else if(type==="duck"){
      gain.gain.setValueAtTime(1,now);
      gain.gain.linearRampToValueAtTime(0.35,now+seconds/2);
      gain.gain.linearRampToValueAtTime(1,now+seconds);
    }
  }
  function switchSource(next) {
    if(next===sourceMode) return;
    if(next==="youtube"){ if(playing) stopAll(); setYtOpened(true); }
    setSourceMode(next);
    setAiReason(next==="youtube"
      ? "AI: YouTube DJ page — tell me the occasion (haldi, mehendi, sangeet…), I pick the songs and mix them."
      : "AI: Remix Library mode — full beatmatch, EQ and echo on open-catalogue tracks.");
  }
  function loadSoundCloud() {
    try {
      const url=new URL(soundCloudInput.trim());
      const host=url.hostname.toLowerCase().replace(/^www\./,"");
      if(!["soundcloud.com","on.soundcloud.com"].includes(host)) throw new Error("Use a SoundCloud track or playlist URL.");
      if(host==="on.soundcloud.com") throw new Error("Short links need to be opened on SoundCloud first; paste the full track or playlist URL.");
      setSoundCloudEmbed(`https://w.soundcloud.com/player/?url=${encodeURIComponent(url.toString())}&color=%238d5be8&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=true&visual=true`);
    } catch(e) { notify(e.message || "Enter a valid SoundCloud URL."); }
  }
  function clearLibrary(){if(playing)stopAll();setQueue([]);setActive(null);notify("Queue cleared.");}
  const queueTracks=queue.map(id=>tracks.find(t=>t.id===id)).filter(Boolean);
  const queueCues=(()=>{ let prev=lastCueStrategy; return queueTracks.map((t,i)=>{
    const c=cuePoint({track:t,mixMode,mode,mood,brief:briefParsed,setPosition:playedRef.current.length+i,previousCueStrategy:prev});
    prev=c.strategy; return c; }); })();
  useEffect(()=>{
    const id=setInterval(()=>{
      const n=nodesRef.current, a=audioRef.current, b=nextAudioRef.current;
      if(!a||!b) return;
      const liveDeck=n.activeDeck||"A", live=liveDeck==="A"?a:b;
      const curTrack=tracksRef.current.find(t=>t.id===activeRef.current);
      const bpm=curTrack?.bpm||null;
      const beatPos=bpm?live.currentTime*bpm/60:0;
      const level=(an)=>{if(!an)return 0;const buf=new Uint8Array(an.fftSize);an.getByteTimeDomainData(buf);
        let sum=0;for(const v of buf){const d=(v-128)/128;sum+=d*d;}return Math.min(1,Math.sqrt(sum/buf.length)*3.2);};
      const tr=transitionRef.current;
      const liveDuration=Number.isFinite(live.duration)&&live.duration>0?live.duration:(curTrack?.duration||0);
      const played=playedElapsed(live.currentTime||0,cueOffsetRef.current);
      const effDuration=effectiveDuration(liveDuration,cueOffsetRef.current);
      if(playing) maybePreloadNext(); // pre-cue incoming deck at its drop
      // Sample live analyser energy ~2x/sec for the smart-mix brain.
      const liveLevel=level(liveDeck==="A"?n.analyserA:n.analyserB);
      const er=energyRef.current;
      if(playing && curTrack && !tr) {
        if(er.trackId!==curTrack.id || Math.abs(played-er.lastElapsed)>4) { er.trackId=curTrack.id; er.samples=[]; }
        if(performance.now()-er.lastSampleAt>=450) { er.lastSampleAt=performance.now();
          er.samples.push({t:played,level:liveLevel});
          if(er.samples.length>500) er.samples.splice(0,er.samples.length-500); }
        er.lastElapsed=played;
      }
      let plan=seekPlan({elapsed:played,duration:effDuration,bpm,mixMode:mixModeRef.current,mode:modeRef.current,mood:moodRef.current,mixAfterSeconds:mixAfterRef.current,crossfadeSeconds:crossfadeRef.current,...smartContext(curTrack), brief: briefRef.current});
      let mixState=null, mixReason="";
      if(mixModeRef.current==="smart" && curTrack) {
        const nextTrack=tracksRef.current.find(t=>t.id===queueRef.current[0]);
        const decision=recordSmartDecision(curTrack, smartMixDecision({elapsed:played,duration:effDuration,bpm,mode:modeRef.current,mood:moodRef.current,crossfadeSeconds:crossfadeRef.current,energySamples:er.trackId===curTrack.id?er.samples:[],nextBpm:nextTrack?.bpm,...smartContext(curTrack), brief: briefRef.current, crowdHeat: crowdRef.current}));
        mixState=decision.strategyLabel||decision.state; mixReason=decision.reason;
        plan={...plan,nextMixIn:decision.nextMixIn};
        if(playing && queueRef.current.length && !tr && smartStateRef.current!==`${decision.strategy}:${decision.state}`) {
          smartStateRef.current=`${decision.strategy}:${decision.state}`; setAiReason(decision.reason);
        }
      }
      setFxLive({
        beat:bpm?Math.floor(beatPos)%4:-1, beatPulse:bpm?Math.max(0,1-(beatPos%1)*3):0,
        barsPlayed:bpm?Math.floor(beatPos/4):0,
        nextMixIn:playing?plan.nextMixIn:null, mixState, mixReason, elapsed:live.currentTime||0, trackDuration:liveDuration,
        levelA:level(n.analyserA), levelB:level(n.analyserB),
        gainA:n.gainA?n.gainA.gain.value:1, gainB:n.gainB?n.gainB.gain.value:0,
        rateA:a.playbackRate, rateB:b.playbackRate,
        filterA:n.filterA?n.filterA.frequency.value:22000, filterB:n.filterB?n.filterB.frequency.value:22000,
        echoWet:n.wet?n.wet.gain.value:0, reverbWet:n.reverbWet?n.reverbWet.gain.value:0,
        crossfadePct:tr?Math.min(100,(performance.now()-tr.startedAt)/tr.durationMs*100):null
      });
    },110);
    return ()=>clearInterval(id);
  },[playing]);
  const deckTrackA=tracks.find(t=>t.id===deckTracks.A), deckTrackB=tracks.find(t=>t.id===deckTracks.B);
  const seekDuration=fxLive.trackDuration||current?.duration||0;
  const seekElapsed=scrub!==null?scrub:(fxLive.elapsed||0);
  const seekPct=seekDuration?Math.min(100,seekElapsed/seekDuration*100):0;
  const seekDisabled=!current||!!transition;
  const commitScrub=()=>{ if(scrubRef.current===null) return; const v=scrubRef.current; scrubRef.current=null; seekTo(v); };
  const liveDeck=nodesRef.current.activeDeck||"A";

  return <div className="app-shell">
    <audio ref={audioRef} preload="metadata" crossOrigin="anonymous" />
    <audio ref={nextAudioRef} preload="metadata" crossOrigin="anonymous" />
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><AudioLines size={21}/></div><span>VYBE<span className="brand-dot">.</span></span><small>AI DJ STUDIO</small></div>
      <div className="top-center"><span className="live-dot"/> PERSONAL DJ EXPERIENCE <span className="top-divider"/> BETA 01</div>
      <div className="top-actions"><button className="icon-btn" onClick={()=>setShowSettings(!showSettings)} title="Settings"><Settings2 size={18}/></button><div className="avatar">G</div><span className="guest-label">GUEST MODE</span></div>
    </header>

    <main className="main-wrap">
      <nav className="app-tabs" role="tablist" aria-label="DJ pages">
        <button role="tab" aria-selected={sourceMode==="remix"} className={sourceMode==="remix"?"active":""} onClick={()=>switchSource("remix")}>
          <b>🎧 AI DJ</b><small>Remix Library · Audius · HearThis · Archive — full AI mixing</small></button>
        <button role="tab" aria-selected={sourceMode==="youtube"} className={sourceMode==="youtube"?"active":""} onClick={()=>switchSource("youtube")}>
          <b>▶ YouTube DJ</b><small>Tell the occasion — AI picks original songs & mixes</small></button>
      </nav>
      <div style={{display:sourceMode==="remix"?"block":"none"}}>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={13}/> YOUR SOUND. YOUR DJ. YOUR RULES.</div>
          <h1>Make the room<br/><em>feel something.</em></h1>
          <p>Choose a sound, set the mood, and let your virtual DJ build the journey.</p>
        </div>
        <div className="hero-orb"><div className="orb-ring ring-one"/><div className="orb-ring ring-two"/><div className="orb-core"><AudioLines size={42}/></div><span className="orb-label">VYBE ENGINE</span></div>
      </section>

      <section className="section-block">
        <div className="section-heading"><div><span className="step">01</span><h2>Choose your DJ personality</h2></div><span className="muted-note">ORIGINAL VIRTUAL DJ STYLES</span></div>
        <div className="dj-grid">
          {DJS.map(d=><button key={d.id} className={`dj-card ${selectedDj===d.id?"selected":""}`} onClick={()=>setSelectedDj(d.id)} style={{"--accent":d.color}}>
            <div className="dj-card-top"><span>{d.region}</span><span className="dj-check">{selectedDj===d.id?<Check size={14}/>:<Disc3 size={14}/>}</span></div>
            <div className="dj-art"><div className="dj-art-ring"/><AudioLines size={30}/><span className="dj-art-number">0{DJS.indexOf(d)+1}</span></div>
            <div className="dj-card-bottom"><div><h3>{d.name}</h3><p>{d.style}</p></div><span className="dj-tag">{d.tag}</span></div>
            <p className="dj-desc">{d.desc}</p>
          </button>)}
        </div>
      </section>

      <section className="section-block preferences">
        <div className="section-heading"><div><span className="step">02</span><h2>Shape your sound</h2></div><span className="muted-note">PICK MORE THAN ONE</span></div>
        <div className="preference-columns">
          <div className="preference-panel"><div className="panel-title"><Music2 size={16}/> GENRES</div><div className="chips">{GENRES.map(g=><button key={g} className={`chip ${genres.includes(g)?"active":""}`} onClick={()=>toggleChoice(genres,setGenres,g)}>{g}</button>)}</div></div>
          <div className="preference-panel"><div className="panel-title"><Languages size={16}/> LANGUAGES</div><div className="chips">{LANGS.map(l=><button key={l} className={`chip ${langs.includes(l)?"active":""}`} onClick={()=>toggleChoice(langs,setLangs,l)}>{l}</button>)}</div></div>
        </div>
        <div className="control-row">
          <label>MOOD<select value={mood} onChange={e=>setMood(e.target.value)}>{MOODS.map(x=><option>{x}</option>)}</select></label>
          <label>SET LENGTH<select value={duration} onChange={e=>setDuration(e.target.value)}>{["15","30","45","60","90","120"].map(x=><option value={x}>{x} MINUTES</option>)}</select></label>
          <label>ENERGY MODE<div className="segmented">{MODES.map(x=><button className={mode===x?"active":""} onClick={()=>setMode(x)}>{x}</button>)}</div></label>
        </div>
      </section>

      <section className="prompt-section">
        <div className="prompt-head"><div><span className="step">03</span><h2>Tell your DJ what you want</h2></div><span className="ai-pill"><Sparkles size={12}/> SET BUILDER</span></div>
        <textarea value={brief} onChange={e=>setBrief(e.target.value)} placeholder="Describe your perfect set — English ya Hinglish, jaise: shuru slow phir full party, sirf Punjabi, no sad songs"/>
        <div className="brief-understood" aria-live="polite">
          <span className="brief-understood-label"><Sparkles size={11}/> DJ UNDERSTOOD</span>
          {briefParsed.chips.length
            ? briefParsed.chips.map(c=><span className="brief-chip" key={c}>{c}</span>)
            : <span className="brief-chip brief-chip-empty">Tell me the vibe — slow start, 90s, wedding, only Punjabi, no sad songs, 128 BPM, 1 hour…</span>}
        </div>
        <div className="prompt-bottom"><span>Example: “Shuru slow phir full party, 90s Bollywood wedding set, no sad songs, 1 hour.” Brief overrides Shape your sound.</span><button className="primary-btn" onClick={generateSet}><Sparkles size={16}/> GENERATE MY SET</button></div>
      </section>

      <section className="crowd-bar">
        <span className="crowd-label">CROWD</span>
        <button onClick={()=>crowdFeedback("hot")} title="Crowd is loving it — hold the peak, go bigger">🔥 HOT</button>
        <span className="crowd-meter"><i style={{width:`${crowdHeat}%`}}/></span>
        <b>{crowdHeat}% · {crowdState(crowdHeat).toUpperCase()}{romantic?" · ROMANTIC MODE 🌙":""}</b>
        <button onClick={()=>crowdFeedback("cold")} title="Crowd is cooling — mix sooner into an anthem">😐 COLD</button>
      </section>
      </div>
      {ytOpened&&<section className="yt-section" style={{display:sourceMode==="youtube"?"block":"none"}}>
        <YouTubeDj active={sourceMode==="youtube"} mixMode={mixMode} mixAfter={mixAfter}
          crossfade={crossfade} mode={mode} mood={mood} brief={briefParsed} volume={volume}
          autoMix={autoMix} effectsEnabled={aiEffects} notify={notify} onReason={setAiReason}
          crowdHeat={crowdHeat} voiceShouts={voiceShouts} shoutFreq={shoutFreq}
          mashupMode={mashupMode} loopRoll={loopRoll} romantic={romantic}/>
        <div className="ai-reason"><Sparkles size={13}/> {aiReason}</div>
        <div className="transport yt-mode-controls">
          <div className="segmented mix-mode" role="group" aria-label="Mix mode">
            <button className={mixMode==="smart"?"active":""} onClick={()=>setMixMode("smart")}>SMART MIX</button>
            <button className={mixMode==="quick"?"active":""} onClick={()=>setMixMode("quick")}>QUICK MIX ~{mixAfter}s</button>
            <button className={mixMode==="full"?"active":""} onClick={()=>setMixMode("full")}>FULL SONGS</button>
          </div>
          <button className={`auto-btn ${autoMix?"active":""}`} onClick={()=>setAutoMix(!autoMix)}><Waves size={14}/> AUTO MIX {autoMix?"ON":"OFF"}</button>
          <button className={`auto-btn ${aiEffects?"active":""}`} onClick={()=>setAiEffects(!aiEffects)}><Sparkles size={14}/> AI EFFECTS {aiEffects?"ON":"OFF"}</button>
        </div>
      </section>}
      <section className="studio-grid" style={{display:sourceMode==="remix"?"grid":"none"}}>
        <div className="console-panel">
          <div className="panel-header"><div><span className="step">04</span><h2>Live DJ console</h2></div><span className={`status-pill ${playing?"is-live":""}`}><i/>{playing?"PLAYING":"STANDBY"}</span></div>
          <div className="deck-area">
            <div className="deck-art"><div className="vinyl"><div className="vinyl-center"><AudioLines size={22}/></div></div><span className="deck-label">DECK A</span></div>
            <div className="track-info"><span className="now-playing">NOW PLAYING</span><h3>{current?.title||"Your next great set"}</h3><p>{current?.artist||"Generate a set — tracks are sourced for you"}</p><div className="track-meta"><span><Zap size={12}/> {current?.bpm?`${current.bpm} BPM · ${current.key||"Key —"}`:"BPM —"}</span><span><Radio size={12}/> {dj.style}</span>{deckCues[liveDeck]>0&&<span><Zap size={12}/> CUED AT {fmtTime(deckCues[liveDeck])}</span>}</div></div>
          </div>
          <div className="waveform"><div className="wave-label"><span>LIVE OUTPUT</span><span>{fmtTime(seekElapsed)} / {seekDuration?fmtTime(seekDuration):"--:--"}</span></div><div className="wave-bars">{Array.from({length:64},(_,i)=><i key={i} style={{height:`${12+Math.abs(Math.sin(i*2.4)*Math.cos(i*.41))*70}%`,opacity:i<seekPct/100*64?1:.35}}/>)}</div>
            <input className="seek-bar" type="range" min="0" max="1000" aria-label="Seek within current song"
              value={seekDuration?Math.round(seekElapsed/seekDuration*1000):0} disabled={seekDisabled||!seekDuration}
              title={transition?"Seeking is locked during a mix transition":seekDuration?"Drag to scrub through the song":"Track length still loading"}
              onChange={e=>{const v=Number(e.target.value)/1000*seekDuration; scrubRef.current=v; setScrub(v);}}
              onPointerUp={commitScrub} onKeyUp={commitScrub} onBlur={commitScrub}/>
            <div className="seek-controls">
              <button onClick={()=>seekBy(10)} disabled={seekDisabled} title="Fast-forward 10 seconds (→ key)"><FastForward size={13}/> +10s</button>
              <button onClick={()=>seekBy(30)} disabled={seekDisabled} title="Fast-forward 30 seconds (Shift+→)"><FastForward size={13}/> +30s</button>
              <button className="skip-to-mix" onClick={skipToMix} disabled={seekDisabled} title="End this song now — AI mixes into the next track"><SkipForward size={13}/> SKIP TO MIX</button>
              <span className="seek-hint">drag bar to scrub · → +10s · Shift+→ +30s</span>
            </div></div>
          <div className="transport">
            <button className="transport-btn" onClick={previousTrack}><SkipBack size={18}/></button>
            <button className="play-btn" onClick={()=>playing?stopAll():current?playTrack(current,false):startSet()}>{playing?<Pause size={22} fill="currentColor"/>:<Play size={22} fill="currentColor"/>}</button>
            <button className="transport-btn" onClick={nextTrack}><SkipForward size={18}/></button>
            <div className="transport-spacer"/>
            <label className="volume-control"><Volume2 size={15}/><input type="range" min="0" max="100" value={volume} onChange={e=>setMasterVolume(Number(e.target.value))}/></label>
            <button className={`auto-btn ${autoMix?"active":""}`} onClick={()=>setAutoMix(!autoMix)}><Waves size={14}/> AUTO MIX {autoMix?"ON":"OFF"}</button>
            <div className="segmented mix-mode" role="group" aria-label="Mix mode">
              <button className={mixMode==="smart"?"active":""} onClick={()=>setMixMode("smart")} title="SMART MIX — AI reads the vibe like a real DJ and varies the move every track">SMART MIX</button>
              <button className={mixMode==="quick"?"active":""} onClick={()=>setMixMode("quick")} title="QUICK MIX — every ~30s (fixed interval)">QUICK MIX ~{mixAfter}s</button>
              <button className={mixMode==="full"?"active":""} onClick={()=>setMixMode("full")} title="FULL SONGS — mix at the end">FULL SONGS</button>
            </div>
          </div>
          <div className="ai-reason"><Sparkles size={13}/> {aiReason}</div>
          <div className="fx-panel">
            <div className="fx-head"><span><Waves size={13}/> LIVE FX — WHAT THE AI IS DOING</span>
              <span className="beat-dots">{[0,1,2,3].map(i=><i key={i} className={fxLive.beat===i?"on":""} style={fxLive.beat===i?{transform:`scale(${1+fxLive.beatPulse*.7})`}:{}}/>)}</span>
              <span>{current?.bpm?`${current.bpm} BPM · bar ${fxLive.barsPlayed+1}`:"BPM —"}{mixMode==="smart"&&playing?` · AI deciding… est. mix in ${fxLive.nextMixIn??"—"}s`:mixMode==="quick"&&fxLive.nextMixIn!==null?` · next mix in ${fxLive.nextMixIn}s`:""}</span></div>
            {[["A",deckTrackA,fxLive.levelA,fxLive.gainA,fxLive.rateA,fxLive.filterA],["B",deckTrackB,fxLive.levelB,fxLive.gainB,fxLive.rateB,fxLive.filterB]].map(([d,t,level,gain,rate,freq])=>
              <div className={`fx-deck ${liveDeck===d&&playing?"live":""}`} key={d}>
                <b>DECK {d}</b><span className="fx-deck-title">{t?t.title:"—"}</span>
                <span>{t?.bpm?`${t.bpm} BPM`:"BPM —"}</span>
                {deckCues[d]>0&&<span className="fx-on" title="This deck was cued mid-track at its hook/drop">CUE {fmtTime(deckCues[d])}</span>}
                <span className={Math.abs(rate-1)>.005?"fx-on":""}>TEMPO {((rate-1)*100).toFixed(1)}%</span>
                <span className={freq<18000?"fx-on":""}>FILTER {freq>=1000?`${(freq/1000).toFixed(1)}kHz`:`${Math.round(freq)}Hz`}</span>
                <span className="fx-meter"><i style={{width:`${Math.round(level*100)}%`}}/></span>
                <span>VOL {Math.round(gain*100)}%</span>
              </div>)}
            <div className="fx-crossfade"><span>{transition?`CROSSFADING${transition.smart?" · SMART MIX":transition.fast?" · QUICK MIX":""} ${transition.fromBpm||"—"}→${transition.toBpm||"—"} BPM`:"CROSSFADE"}</span>
              <span className="fx-bar"><i style={{width:`${fxLive.crossfadePct||0}%`}}/></span>
              <span>{fxLive.crossfadePct!==null?`${Math.round(fxLive.crossfadePct)}%`:"idle"}</span></div>
            <div className="fx-badges">
              <span className={fxLive.echoWet>.02?"on":""}>ECHO {Math.round(fxLive.echoWet/.42*100)}%</span>
              <span className={fxLive.reverbWet>.02?"on":""}>REVERB {Math.round(fxLive.reverbWet/.5*100)}%</span>
              <span className={filter<95?"on":""}>MASTER FILTER {filter}%</span>
              <span className={bass!==50?"on":""}>BASS {bass-50>0?"+":""}{bass-50}</span>
              <span className={treble!==50?"on":""}>TREBLE {treble-50>0?"+":""}{treble-50}</span>
              <span className={beatSync?"on":""}>BEAT SYNC {beatSync?"ON":"OFF"}</span>
              <span className="on">{mixMode==="smart"?`SMART MIX${fxLive.mixState?` · ${fxLive.mixState.replace(/-/g," ").toUpperCase()}`:""}`:mixMode==="quick"?`QUICK MIX ~${mixAfter}s`:"FULL SONGS"}</span>
            </div>
          </div><FxPad onVolumeEffect={manualVolumeEffect} onTrigger={(pad)=>setAiReason(`AI: you fired ${pad.label} — nice.`)}/><div className="console-footer"><span><span className="tiny-dot"/> {status}</span><button onClick={()=>setShowSettings(!showSettings)}><SlidersHorizontal size={14}/> MIX SETTINGS</button></div>
          {showSettings&&<div className="settings-drawer"><div className="drawer-head">MIX SETTINGS <button onClick={()=>setShowSettings(false)}><X size={15}/></button></div><label>Crossfade duration <b>{crossfade}s</b><input type="range" min="2" max="16" value={crossfade} onChange={e=>setCrossfade(Number(e.target.value))}/></label>
          <label>Mix mode</label>
          <div className="segmented mix-mode-settings">
            <button className={mixMode==="smart"?"active":""} onClick={()=>setMixMode("smart")}>SMART MIX</button>
            <button className={mixMode==="quick"?"active":""} onClick={()=>setMixMode("quick")}>QUICK MIX</button>
            <button className={mixMode==="full"?"active":""} onClick={()=>setMixMode("full")}>FULL SONGS</button>
          </div>
          <div className="mix-mode-desc">
            <span className={mixMode==="quick"?"on":""}>QUICK MIX — every ~30s</span>
            <span className={mixMode==="smart"?"on":""}>SMART MIX — AI reads the vibe like a real DJ</span>
            <span className={mixMode==="full"?"on":""}>FULL SONGS — mix at the end</span>
          </div>
          <p>{mixMode==="smart"?"Smart Mix (default, ultra-smart): like a real DJ, it varies the move every track — sometimes the hook lands fully, sometimes a pre-hook twist, an early-chorus switch, or riding the second drop. Never the same move twice in a row, never a fixed timer, never waiting for the song to end. Incoming tracks are cued mid-song at their hook/drop, not from 0:00.":mixMode==="quick"?"Quick Mix: mixes every fixed interval below (~30s), aligned to an 8-bar phrase. Incoming tracks are cued mid-song at their hook/drop, not from 0:00.":"Full Songs: each track plays through from the very top, mixing at the end."}</p>
          <label>Quick mix: mix to next song after <b>~{mixAfter}s</b><input type="range" min="20" max="90" step="5" value={mixAfter} disabled={mixMode!=="quick"} onChange={e=>setMixAfter(Number(e.target.value))}/></label>
          <label className="fx-toggle"><span>AI transition effects (riser/whoosh/impact/stutter/duck)</span><input type="checkbox" checked={aiEffects} onChange={e=>setAiEffects(e.target.checked)}/></label>
          <label className="fx-toggle"><span>Voice DJ shouts (off in romantic mode)</span><input type="checkbox" checked={voiceShouts} onChange={e=>setVoiceShouts(e.target.checked)}/></label>
          <label>Shout frequency <b>{shoutFreq}%</b><input type="range" min="0" max="80" step="5" value={shoutFreq} onChange={e=>setShoutFreq(Number(e.target.value))}/></label>
          <label className="fx-toggle"><span>Mashup layering (hook over beat when BPM/key fit)</span><input type="checkbox" checked={mashupMode} onChange={e=>setMashupMode(e.target.checked)}/></label>
          <label className="fx-toggle"><span>Loop roll before transitions</span><input type="checkbox" checked={loopRoll} onChange={e=>setLoopRoll(e.target.checked)}/></label>
          <label className="fx-toggle"><span>Approximate tempo matching</span><input type="checkbox" checked={beatSync} onChange={e=>setBeatSync(e.target.checked)}/></label>
          <label>Bass <b>{bass-50>0?"+":""}{bass-50}</b><input type="range" min="0" max="100" value={bass} onChange={e=>{setBass(Number(e.target.value));updateFx("bass",Number(e.target.value));}}/></label>
          <label>Treble <b>{treble-50>0?"+":""}{treble-50}</b><input type="range" min="0" max="100" value={treble} onChange={e=>{setTreble(Number(e.target.value));updateFx("treble",Number(e.target.value));}}/></label>
          <label>Low-pass filter <b>{filter}%</b><input type="range" min="0" max="100" value={filter} onChange={e=>{setFilter(Number(e.target.value));updateFx("filter",Number(e.target.value));}}/></label>
          <label>Echo <b>{echo}%</b><input type="range" min="0" max="100" value={echo} onChange={e=>{setEcho(Number(e.target.value));updateFx("echo",Number(e.target.value));}}/></label>
          <label>Reverb <b>{reverb}%</b><input type="range" min="0" max="100" value={reverb} onChange={e=>{setReverb(Number(e.target.value));updateFx("reverb",Number(e.target.value));}}/></label>
          <p>Tempo matching adjusts playback speed by up to ±6% using estimated BPM. This is not pitch-preserving time-stretching or a validated beat-grid sync. Use the conservative crossfade when estimates are uncertain.</p></div>}
        </div>
        <div className="library-panel">
          <div className="panel-header"><div><span className="step">05</span><h2>Sourced for you · Audius + HearThis + Archive</h2></div><span className="track-count">{tracks.length} TRACKS</span></div>
          <div className="fav-search">
            <div className="sc-heading"><span><Heart size={14}/> SEARCH YOUR FAVOURITE SONG</span><small>ADD LIVE · NO SIGNUP</small></div>
            <div className="search-box fav-input"><Search size={14}/><input value={favQuery} onChange={e=>setFavQuery(e.target.value)} placeholder="Song or artist name — e.g. Kesariya remix"/></div>
            {favSearching&&<p className="fav-note">Searching Audius, HearThis & Archive…</p>}
            {favError&&<p className="fav-note fav-error">{favError}</p>}
            {!favSearching&&favSearched&&!favError&&favResults.length===0&&<p className="fav-note">No matches — try adding "remix" or the artist name. Originals may only be on SoundCloud below.</p>}
            <div className="fav-results">
              {favResults.map(t=>{const inSet=isInSet(queue,active,t.id);return <div className="track-row fav-row" key={t.id}>
                {t.artwork&&<img className="track-art" src={t.artwork} alt="" loading="lazy"/>}
                <div className="track-main"><b>{t.title}{inSet&&<span className="in-set-badge">IN SET</span>}{requestedIds.includes(t.id)&&<span className="in-set-badge">REQUEST</span>}</b><span>{t.artist} · {t.genre} · {t.bpm?`${t.bpm} BPM · ${t.key||"key —"}`:"BPM —"} · {fmtTime(t.duration)} <span className="source-badge">{t.source||"Audius"}</span>{mixMode!=="full"&&<span className="source-badge cue-badge" title="AI will cue this track mid-song at its hook/drop when mixing in">CUE {fmtTime(cuePoint({track:t,mixMode,mode,mood,brief:briefParsed,setPosition:playedRef.current.length+queue.length,previousCueStrategy:lastCueStrategy}).seconds)}</span>}</span></div>
                <div className="fav-actions">
                  <button onClick={()=>favMixNow(t)} title="AI mixes into this song right now"><Zap size={12}/> MIX NOW</button>
                  <button onClick={()=>favPlayNext(t)} title="Play right after the current song"><PlayCircle size={12}/> PLAY NEXT</button>
                  <button onClick={()=>favAddToSet(t)} title="Append to the end of your set"><ListPlus size={12}/> ADD</button>
                  <button onClick={()=>favRequest(t)} title="Request line — AI slots it at the right energy moment"><Heart size={12}/> REQUEST</button>
                </div>
              </div>;})}
            </div>
          </div>
          <button className="upload-zone" onClick={generateSet} disabled={loading}><Sparkles size={21}/><b>{loading?"SOURCING FROM AUDIUS...":"SOURCE TRACKS FOR MY SET"}</b><span>No uploads, no signup · open catalogue via Audius</span></button>
          <div className="library-toolbar"><div className="search-box"><Search size={14}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search sourced tracks"/></div><button onClick={clearLibrary} className="text-btn">CLEAR QUEUE</button></div>
          <div className="track-list">
            {filteredTracks.length===0?<div className="empty-state"><Disc3 size={27}/><p>{loading?"Sourcing tracks…":"No tracks yet."}</p><span>Pick a DJ, genres and mood, then generate your set.</span></div>:filteredTracks.map(t=><div className={`track-row ${active===t.id?"current-track":""}`} key={t.id}>
              {t.artwork&&<img className="track-art" src={t.artwork} alt="" loading="lazy"/>}<button className="track-play" onClick={()=>playTrack(t)}>{active===t.id&&playing?<Pause size={14}/>:<Play size={14}/>}</button>
              <div className="track-main"><b>{t.title}</b><span>{t.artist} · {t.genre} · {t.bpm?`${t.bpm} BPM · ${t.key||"key —"}`:"BPM —"} · {fmtTime(t.duration)} <span className="source-badge">{t.source||"Audius"}</span></span></div>
              <button className="add-queue" onClick={()=>addToQueue(t)} title="Add to queue"><Plus size={16}/></button>
            </div>)}
          </div>
          <div className="queue-block"><div className="queue-title"><span><Repeat2 size={14}/> UP NEXT</span><b>{queue.length}</b></div>{queueTracks.slice(0,3).map((t,i)=><div className="queue-row" key={t.id}><span>{String(i+1).padStart(2,"0")}</span><span className="queue-title-text">{t.title}</span>{requestedIds.includes(t.id)&&<span className="source-badge cue-badge">REQUEST</span>}{queueCues[i]?.seconds>0&&<span className="source-badge cue-badge" title={`AI cues this at its ${queueCues[i].label} when mixing in`}>CUE {fmtTime(queueCues[i].seconds)}</span>}</div>)}{queue.length>3&&<small>+ {queue.length-3} more tracks</small>}{!queue.length&&<small>Generate a set or add tracks to the queue.</small>}<button className="start-set-btn" onClick={startSet}><Play size={14} fill="currentColor"/> PLAY MY SET</button></div>
          <div className="soundcloud-box"><div className="sc-heading"><span><Radio size={14}/> SOUNDCLOUD PLAYER</span><small>OFFICIAL EMBED</small></div><div className="sc-input-row"><input value={soundCloudInput} onChange={e=>setSoundCloudInput(e.target.value)} placeholder="Paste a public SoundCloud track / playlist URL"/><button onClick={loadSoundCloud}>LOAD</button></div>{soundCloudEmbed?<iframe title="SoundCloud official player" width="100%" height="166" scrolling="no" frameBorder="0" allow="autoplay" src={soundCloudEmbed}/>:<p>Paste a public SoundCloud link to play it in the official embedded player. SoundCloud widget audio remains separate from the two-deck local mixing engine.</p>}</div>
        </div>
      </section>

      <section className="source-note" style={{display:sourceMode==="remix"?"flex":"none"}}><Info size={15}/><p><b>No uploads needed.</b> Tracks are streamed from open catalogues — Audius, HearThis and Internet Archive (remixes, mashups, independent and old recordings — more songs, but not current Bollywood/Hollywood masters) — and the official SoundCloud player. BPM/key come from source metadata where available (Archive tracks show BPM —); tempo matching is approximate (±6% playback-rate, not pitch-preserving beat-grid sync).</p></section>
    </main>
    <footer><div className="brand footer-brand"><div className="brand-mark"><AudioLines size={17}/></div><span>VYBE<span className="brand-dot">.</span></span></div><span>MAKE EVERY MOMENT SOUND BETTER.</span><span>PROTOTYPE · NOT A DJ-GRADE MIX ENGINE YET</span></footer>
    {toast&&<div className="toast"><Check size={15}/>{toast}</div>}
  </div>;
}
