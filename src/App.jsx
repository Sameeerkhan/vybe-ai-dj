import React, { useEffect, useMemo, useRef, useState } from "react";
import { sourceTracks } from "./audius.js";
import { pickNextTrack, planCrossfade } from "./aiDj.js";
import { sequenceTracks } from "./setSequencer.js";
import {
  AudioLines, Play, Pause, SkipForward, SkipBack, Search, SlidersHorizontal,
  Sparkles, Headphones, Radio, Music2, Volume2, Waves, Disc3, Heart, Plus, X,
  ChevronDown, Shuffle, Repeat2, Settings2, Clock3, Languages, Zap, Check, Info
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
  const [volume,setVolume] = useState(82);
  const [progress,setProgress] = useState(0);
  const [status,setStatus] = useState("Sourcing tracks from Audius…");
  const [loading,setLoading] = useState(false);
  const [search,setSearch] = useState("");
  const [soundCloudInput,setSoundCloudInput] = useState("https://soundcloud.com/aarush-ram/sets/bollywood-party-hits-party");
  const [soundCloudEmbed,setSoundCloudEmbed] = useState("");
  const [showSettings,setShowSettings] = useState(false);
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

  useEffect(()=>{activeRef.current=active},[active]);
  useEffect(()=>{queueRef.current=queue},[queue]);
  useEffect(()=>{tracksRef.current=tracks},[tracks]);
  useEffect(()=>()=>{if(fadeTimer.current)clearInterval(fadeTimer.current);},[]);
  useEffect(()=>{loadTracks();},[]);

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
      low.type="lowshelf"; low.frequency.value=180; high.type="highshelf"; high.frequency.value=4500;
      lowpass.type="lowpass"; lowpass.frequency.value=22000; delay.delayTime.value=.28; feedback.gain.value=.18;
      wet.gain.value=0; dry.gain.value=1;
      sourceA.connect(gainA); sourceB.connect(gainB);
      gainA.connect(low); gainB.connect(low);
      low.connect(high); high.connect(lowpass);
      lowpass.connect(dry); lowpass.connect(delay); delay.connect(feedback); feedback.connect(delay); delay.connect(wet);
      dry.connect(master); wet.connect(master); master.connect(ctx.destination);
      gainA.gain.value=1; gainB.gain.value=0; master.gain.value=volume/100;
      ctxRef.current=ctx; nodesRef.current={gainA,gainB,master,sourceA,sourceB,low,high,lowpass,delay,wet,dry,activeDeck:"A"};
    }
    if (ctxRef.current.state==="suspended") await ctxRef.current.resume();
  }
  function setMasterVolume(v) {
    setVolume(v);
    if(nodesRef.current.master) nodesRef.current.master.gain.setTargetAtTime(v/100,ctxRef.current.currentTime,.03);
  }
  function updateFx(name, value) {
    const n=nodesRef.current; if(!ctxRef.current) return;
    const map={bass:[-12,12],treble:[-12,12],filter:[300,22000],echo:[0,.42]};
    const [min,max]=map[name] || [0,1]; const v=min+(max-min)*value/100;
    const target=name==="bass"?n.low:name==="treble"?n.high:name==="filter"?n.lowpass:name==="echo"?n.wet:null;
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
      playedRef.current=[...playedRef.current.filter(id=>id!==track.id),track.id]; setActive(track.id); setPlaying(true); setProgress(0); setStatus(`Now mixing · ${track.title}`);
      fadeStartedRef.current=false;
    } catch(e) { setStatus(e.message || "Could not start playback"); notify("Tap play again to allow audio playback."); }
  }
  function stopAll() {
    [audioRef.current,nextAudioRef.current].forEach(a=>{a.pause();});
    setPlaying(false); setProgress(0); setStatus("Paused");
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
  function startAutoFade() {
    if(!autoMix || fadeStartedRef.current || !current || !queueRef.current.length) return;
    const a=audioRef.current, b=nextAudioRef.current;
    const activeDeck=nodesRef.current.activeDeck;
    const live=activeDeck==="A"?a:b;
    const remaining=(live.duration||0)-live.currentTime;
    if(!Number.isFinite(remaining) || remaining>crossfade+1 || remaining<0) return;
    fadeStartedRef.current=true;
    const [nextId,...rest]=queueRef.current;
    const next=tracksRef.current.find(t=>t.id===nextId);
    if(!next) return;
    setQueue(rest);
    const target=activeDeck==="A"?b:a;
    const targetGain=activeDeck==="A"?nodesRef.current.gainB:nodesRef.current.gainA;
    const oldGain=activeDeck==="A"?nodesRef.current.gainA:nodesRef.current.gainB;
    target.src=next.url; target.currentTime=0; target.load();
    const activeTrack=tracksRef.current.find(t=>t.id===activeRef.current);
    const plan=planCrossfade(activeTrack,next,{baseSeconds:crossfade,mode});
    setAiReason(plan.reasoning);
    target.playbackRate=beatSync && (activeTrack?.bpmConfidence||0)>=0.45 && (next.bpmConfidence||0)>=0.45 ? plan.playbackRate : 1;
    target.play().then(()=>{
      const now=ctxRef.current.currentTime, dur=plan.seconds;
      targetGain.gain.cancelScheduledValues(now); oldGain.gain.cancelScheduledValues(now);
      targetGain.gain.setValueAtTime(0,now); targetGain.gain.linearRampToValueAtTime(1,now+dur);
      oldGain.gain.setValueAtTime(1,now); oldGain.gain.linearRampToValueAtTime(0,now+dur);
      setTimeout(()=>{
        oldGain.gain.value=0;
        nodesRef.current.activeDeck=activeDeck==="A"?"B":"A";
        setActive(next.id); setStatus(`Auto-mix transition · ${next.title}`); fadeStartedRef.current=false;
      },dur*1000);
    }).catch(()=>{setQueue(q=>[next.id,...q]);fadeStartedRef.current=false;});
  }

  useEffect(()=>{
    const a=audioRef.current;
    const tick=()=>{
      if(!a || !current) return;
      const activeDeck=nodesRef.current.activeDeck;
      const live=activeDeck==="A"?a:nextAudioRef.current;
      setProgress(live.duration ? live.currentTime/live.duration*100 : 0);
      if(live===a) startAutoFade();
      else {
        const remaining=(live.duration||0)-live.currentTime;
        if(autoMix && remaining<=crossfade+1 && !fadeStartedRef.current) startAutoFade();
      }
    };
    const onEnded=(event)=>{
      const activeElement=nodesRef.current.activeDeck==="A"?a:nextAudioRef.current;
      if(event.currentTarget===activeElement && !fadeStartedRef.current) nextTrack();
    };
    a.addEventListener("timeupdate",tick); nextAudioRef.current.addEventListener("timeupdate",tick);
    a.addEventListener("ended",onEnded); nextAudioRef.current.addEventListener("ended",onEnded);
    return ()=>{a.removeEventListener("timeupdate",tick);nextAudioRef.current.removeEventListener("timeupdate",tick);a.removeEventListener("ended",onEnded);nextAudioRef.current.removeEventListener("ended",onEnded);};
  },[current,autoMix,crossfade]);

  async function loadTracks() {
    setLoading(true);
    try {
      const found = await sourceTracks({ djId:selectedDj, genres, langs, mood, mode, brief });
      setTracks(found);
      setStatus(`${found.length} tracks sourced from Audius · ${dj.name}`);
      return found;
    } catch(e) {
      setStatus("Could not reach Audius — check your connection and retry.");
      notify("Audius sourcing failed. Try Generate again.");
      return [];
    } finally { setLoading(false); }
  }
  function addToQueue(track) {
    setQueue(old=>old.includes(track.id)?old:[...old,track.id]);
    notify(`Added "${track.title}" to queue`);
  }
  async function generateSet() {
    const pool = await loadTracks();
    if(!pool.length){notify("No tracks found for this selection — try other genres.");return;}
    const top = pool.slice(0, 40);
    // AI brain sequences the set: energy arc, BPM/key smoothness, no repeats, artist spacing.
    const ordered = [];
    let cursor = null;
    const targetGuess = Math.max(1, Math.ceil(Number(duration)*60/210));
    while (ordered.length < Math.min(top.length, targetGuess + 4)) {
      const pick = pickNextTrack(top, cursor, { mode, mood, genres, langs, playedIds: ordered.map(t=>t.id), recentArtists: ordered.slice(-2).map(t=>t.artist), progress: ordered.length/Math.max(1,targetGuess) });
      if (!pick) break;
      ordered.push(pick.track); cursor = pick.track;
      if (ordered.length === 2) setAiReason(pick.reasoning);
    }
    if (!ordered.length) ordered.push(...sequenceTracks(top, mode));
    const avgSeconds = top.reduce((sum,t)=>sum+(t.duration||210),0)/Math.max(1,top.length);
    const targetCount = Math.max(1, Math.min(ordered.length, Math.ceil(Number(duration)*60/Math.max(60,avgSeconds))));
    const chosen = ordered.slice(0,targetCount);
    setQueue(chosen.map(t=>t.id));
    setStatus(`${chosen.length} Audius tracks queued · ${dj.name} · ${mood} · ${mode}`);
    notify(`Your ${mode.toLowerCase()} set is ready.`);
  }
  function startSet() {
    setAutoMix(true); // AI mixes hands-free; user can toggle off anytime
    if(!queue.length){if(current){playTrack(current);return;}generateSet();return;}
    const [id,...rest]=queue; setQueue(rest);
    const t=tracks.find(x=>x.id===id); if(t)playTrack(t);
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

  return <div className="app-shell">
    <audio ref={audioRef} preload="metadata" crossOrigin="anonymous" />
    <audio ref={nextAudioRef} preload="metadata" crossOrigin="anonymous" />
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><AudioLines size={21}/></div><span>VYBE<span className="brand-dot">.</span></span><small>AI DJ STUDIO</small></div>
      <div className="top-center"><span className="live-dot"/> PERSONAL DJ EXPERIENCE <span className="top-divider"/> BETA 01</div>
      <div className="top-actions"><button className="icon-btn" onClick={()=>setShowSettings(!showSettings)} title="Settings"><Settings2 size={18}/></button><div className="avatar">G</div><span className="guest-label">GUEST MODE</span></div>
    </header>

    <main className="main-wrap">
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
        <textarea value={brief} onChange={e=>setBrief(e.target.value)} placeholder="Describe your perfect set..."/>
        <div className="prompt-bottom"><span>Example: “Start with 2000s Bollywood, blend into Punjabi bangers, finish with festival EDM.”</span><button className="primary-btn" onClick={generateSet}><Sparkles size={16}/> GENERATE MY SET</button></div>
      </section>

      <section className="studio-grid">
        <div className="console-panel">
          <div className="panel-header"><div><span className="step">04</span><h2>Live DJ console</h2></div><span className={`status-pill ${playing?"is-live":""}`}><i/>{playing?"PLAYING":"STANDBY"}</span></div>
          <div className="deck-area">
            <div className="deck-art"><div className="vinyl"><div className="vinyl-center"><AudioLines size={22}/></div></div><span className="deck-label">DECK A</span></div>
            <div className="track-info"><span className="now-playing">NOW PLAYING</span><h3>{current?.title||"Your next great set"}</h3><p>{current?.artist||"Generate a set — tracks are sourced for you"}</p><div className="track-meta"><span><Zap size={12}/> {current?.bpm?`${current.bpm} BPM · ${current.key||"Key —"}`:"BPM —"}</span><span><Radio size={12}/> {dj.style}</span></div></div>
          </div>
          <div className="waveform"><div className="wave-label"><span>LIVE OUTPUT</span><span>{current?fmtTime((nodesRef.current.activeDeck==="A"?audioRef.current:nextAudioRef.current)?.currentTime||0):"0:00"} / {current?fmtTime((nodesRef.current.activeDeck==="A"?audioRef.current:nextAudioRef.current)?.duration||0):"0:00"}</span></div><div className="wave-bars">{Array.from({length:64},(_,i)=><i key={i} style={{height:`${12+Math.abs(Math.sin(i*2.4)*Math.cos(i*.41))*70}%`,opacity:i<progress/100*64?1:.35}}/>)}</div><div className="progress-line"><span style={{width:`${progress}%`}}/></div></div>
          <div className="transport">
            <button className="transport-btn" onClick={previousTrack}><SkipBack size={18}/></button>
            <button className="play-btn" onClick={()=>playing?stopAll():current?playTrack(current,false):startSet()}>{playing?<Pause size={22} fill="currentColor"/>:<Play size={22} fill="currentColor"/>}</button>
            <button className="transport-btn" onClick={nextTrack}><SkipForward size={18}/></button>
            <div className="transport-spacer"/>
            <label className="volume-control"><Volume2 size={15}/><input type="range" min="0" max="100" value={volume} onChange={e=>setMasterVolume(Number(e.target.value))}/></label>
            <button className={`auto-btn ${autoMix?"active":""}`} onClick={()=>setAutoMix(!autoMix)}><Waves size={14}/> AUTO MIX {autoMix?"ON":"OFF"}</button>
          </div>
          <div className="ai-reason"><Sparkles size={13}/> {aiReason}</div><div className="console-footer"><span><span className="tiny-dot"/> {status}</span><button onClick={()=>setShowSettings(!showSettings)}><SlidersHorizontal size={14}/> MIX SETTINGS</button></div>
          {showSettings&&<div className="settings-drawer"><div className="drawer-head">MIX SETTINGS <button onClick={()=>setShowSettings(false)}><X size={15}/></button></div><label>Crossfade duration <b>{crossfade}s</b><input type="range" min="2" max="16" value={crossfade} onChange={e=>setCrossfade(Number(e.target.value))}/></label>
          <label className="fx-toggle"><span>Approximate tempo matching</span><input type="checkbox" checked={beatSync} onChange={e=>setBeatSync(e.target.checked)}/></label>
          <label>Bass <b>{bass-50>0?"+":""}{bass-50}</b><input type="range" min="0" max="100" value={bass} onChange={e=>{setBass(Number(e.target.value));updateFx("bass",Number(e.target.value));}}/></label>
          <label>Treble <b>{treble-50>0?"+":""}{treble-50}</b><input type="range" min="0" max="100" value={treble} onChange={e=>{setTreble(Number(e.target.value));updateFx("treble",Number(e.target.value));}}/></label>
          <label>Low-pass filter <b>{filter}%</b><input type="range" min="0" max="100" value={filter} onChange={e=>{setFilter(Number(e.target.value));updateFx("filter",Number(e.target.value));}}/></label>
          <label>Echo <b>{echo}%</b><input type="range" min="0" max="100" value={echo} onChange={e=>{setEcho(Number(e.target.value));updateFx("echo",Number(e.target.value));}}/></label>
          <p>Tempo matching adjusts playback speed by up to ±6% using estimated BPM. This is not pitch-preserving time-stretching or a validated beat-grid sync. Use the conservative crossfade when estimates are uncertain.</p></div>}
        </div>
        <div className="library-panel">
          <div className="panel-header"><div><span className="step">05</span><h2>Sourced for you · Audius</h2></div><span className="track-count">{tracks.length} TRACKS</span></div>
          <button className="upload-zone" onClick={generateSet} disabled={loading}><Sparkles size={21}/><b>{loading?"SOURCING FROM AUDIUS...":"SOURCE TRACKS FOR MY SET"}</b><span>No uploads, no signup · open catalogue via Audius</span></button>
          <div className="library-toolbar"><div className="search-box"><Search size={14}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search sourced tracks"/></div><button onClick={clearLibrary} className="text-btn">CLEAR QUEUE</button></div>
          <div className="track-list">
            {filteredTracks.length===0?<div className="empty-state"><Disc3 size={27}/><p>{loading?"Sourcing tracks…":"No tracks yet."}</p><span>Pick a DJ, genres and mood, then generate your set.</span></div>:filteredTracks.map(t=><div className={`track-row ${active===t.id?"current-track":""}`} key={t.id}>
              {t.artwork&&<img className="track-art" src={t.artwork} alt="" loading="lazy"/>}<button className="track-play" onClick={()=>playTrack(t)}>{active===t.id&&playing?<Pause size={14}/>:<Play size={14}/>}</button>
              <div className="track-main"><b>{t.title}</b><span>{t.artist} · {t.genre} · {t.bpm?`${t.bpm} BPM · ${t.key||"key —"}`:"BPM —"} · {fmtTime(t.duration)}</span></div>
              <button className="add-queue" onClick={()=>addToQueue(t)} title="Add to queue"><Plus size={16}/></button>
            </div>)}
          </div>
          <div className="queue-block"><div className="queue-title"><span><Repeat2 size={14}/> UP NEXT</span><b>{queue.length}</b></div>{queueTracks.slice(0,3).map((t,i)=><div className="queue-row" key={t.id}><span>{String(i+1).padStart(2,"0")}</span>{t.title}</div>)}{queue.length>3&&<small>+ {queue.length-3} more tracks</small>}{!queue.length&&<small>Generate a set or add tracks to the queue.</small>}<button className="start-set-btn" onClick={startSet}><Play size={14} fill="currentColor"/> PLAY MY SET</button></div>
          <div className="soundcloud-box"><div className="sc-heading"><span><Radio size={14}/> SOUNDCLOUD PLAYER</span><small>OFFICIAL EMBED</small></div><div className="sc-input-row"><input value={soundCloudInput} onChange={e=>setSoundCloudInput(e.target.value)} placeholder="Paste a public SoundCloud track / playlist URL"/><button onClick={loadSoundCloud}>LOAD</button></div>{soundCloudEmbed?<iframe title="SoundCloud official player" width="100%" height="166" scrolling="no" frameBorder="0" allow="autoplay" src={soundCloudEmbed}/>:<p>Paste a public SoundCloud link to play it in the official embedded player. SoundCloud widget audio remains separate from the two-deck local mixing engine.</p>}</div>
        </div>
      </section>

      <section className="source-note"><Info size={15}/><p><b>No uploads needed.</b> Tracks are streamed from the open Audius catalogue (independent artists, remixes and mashups — not original Bollywood/Hollywood masters) and the official SoundCloud player. BPM/key come from Audius analysis metadata; tempo matching is approximate (±6% playback-rate, not pitch-preserving beat-grid sync).</p></section>
    </main>
    <footer><div className="brand footer-brand"><div className="brand-mark"><AudioLines size={17}/></div><span>VYBE<span className="brand-dot">.</span></span></div><span>MAKE EVERY MOMENT SOUND BETTER.</span><span>PROTOTYPE · NOT A DJ-GRADE MIX ENGINE YET</span></footer>
    {toast&&<div className="toast"><Check size={15}/>{toast}</div>}
  </div>;
}
