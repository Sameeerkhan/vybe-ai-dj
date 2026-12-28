// App-generated DJ effects (WebAudio synthesis) — layered OVER whatever
// is playing. These never touch the source audio itself: riser/whoosh/
// impact/air-horn/scratch/rewind are synthesised here; stutter/duck are
// volume automation handled by the caller (player/deck volumes).
export const FX_PADS = [
  { id: "riser", label: "RISER", key: "1", kind: "layer" },
  { id: "whoosh", label: "WHOOSH", key: "2", kind: "layer" },
  { id: "impact", label: "IMPACT", key: "3", kind: "layer" },
  { id: "stutter", label: "STUTTER", key: "4", kind: "volume" },
  { id: "duck", label: "DUCK", key: "5", kind: "volume" },
  { id: "airhorn", label: "AIR HORN", key: "6", kind: "layer" },
  { id: "scratch", label: "SCRATCH", key: "7", kind: "layer" },
  { id: "rewind", label: "REWIND", key: "8", kind: "layer" }
];
export const FX_DURATIONS = { riser: 2.4, whoosh: 1.6, impact: 1.1, stutter: 1.8,
  duck: 1.6, airhorn: 0.9, scratch: 1.0, rewind: 1.2 };

let sharedCtx = null;
function audioCtx() {
  if (!sharedCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === "suspended") sharedCtx.resume();
  return sharedCtx;
}
function noiseBuffer(ctx, seconds = 2.5) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// Play a layered effect. volume 0..100 (tasteful default handled by UI).
// Returns duration seconds, or 0 for volume-only effects / no audio.
export function playLayerEffect(type, volume = 55) {
  const ctx = audioCtx();
  if (!ctx) return 0;
  const vol = Math.min(1, Math.max(0, volume / 100)) * 0.5; // tasteful ceiling
  const t = ctx.currentTime;
  const master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
  const noise = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuffer(ctx); return s; };
  const env = (peak, attack, decay) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(master); return g;
  };
  if (type === "riser") {
    const o = ctx.createOscillator(), g = env(0.5, 2.0, 0.35);
    o.type = "sawtooth"; o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(1400, t + 2.1);
    const f = ctx.createBiquadFilter(); f.type = "lowpass";
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(6000, t + 2.1);
    o.connect(f); f.connect(g); o.start(t); o.stop(t + 2.45);
    const n = noise(), nf = ctx.createBiquadFilter(), ng = env(0.35, 2.0, 0.35);
    nf.type = "bandpass"; nf.Q.value = 1.2;
    nf.frequency.setValueAtTime(500, t); nf.frequency.exponentialRampToValueAtTime(7000, t + 2.1);
    n.connect(nf); nf.connect(ng); n.start(t); n.stop(t + 2.45);
  } else if (type === "whoosh") {
    const n = noise(), f = ctx.createBiquadFilter(), g = env(0.8, 0.7, 0.85);
    f.type = "bandpass"; f.Q.value = 0.9;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(5200, t + 0.75);
    f.frequency.exponentialRampToValueAtTime(350, t + 1.55);
    n.connect(f); f.connect(g); n.start(t); n.stop(t + 1.65);
  } else if (type === "impact") {
    const o = ctx.createOscillator(), g = env(1.0, 0.01, 1.0);
    o.type = "sine"; o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.9);
    o.connect(g); o.start(t); o.stop(t + 1.1);
    const n = noise(), f = ctx.createBiquadFilter(), ng = env(0.5, 0.01, 0.4);
    f.type = "lowpass"; f.frequency.value = 900;
    n.connect(f); f.connect(ng); n.start(t); n.stop(t + 0.5);
  } else if (type === "airhorn") {
    [466, 587, 698].forEach(freq => {
      const o = ctx.createOscillator(), g = env(0.32, 0.03, 0.8);
      o.type = "sawtooth"; o.frequency.value = freq;
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1200; f.Q.value = 0.7;
      o.connect(f); f.connect(g); o.start(t); o.stop(t + 0.9);
    });
  } else if (type === "scratch") {
    const n = noise(), f = ctx.createBiquadFilter(), g = env(0.7, 0.05, 0.9);
    f.type = "bandpass"; f.Q.value = 6;
    const wobble = [900, 2600, 700, 3200, 800, 2400, 600];
    wobble.forEach((fr, i) => f.frequency.setValueAtTime(fr, t + i * 0.13));
    n.connect(f); f.connect(g); n.start(t); n.stop(t + 1.0);
  } else if (type === "rewind") {
    const o = ctx.createOscillator(), g = env(0.45, 0.08, 1.05);
    o.type = "triangle"; o.frequency.setValueAtTime(1600, t);
    o.frequency.exponentialRampToValueAtTime(220, t + 1.05);
    o.connect(g); o.start(t); o.stop(t + 1.2);
    const n = noise(), f = ctx.createBiquadFilter(), ng = env(0.3, 0.08, 1.05);
    f.type = "highpass"; f.frequency.setValueAtTime(3000, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 1.05);
    n.connect(f); f.connect(ng); n.start(t); n.stop(t + 1.2);
  } else {
    return 0; // stutter/duck are volume automation, handled by caller
  }
  return FX_DURATIONS[type] || 1;
}
