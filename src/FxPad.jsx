import React, { useEffect, useRef, useState } from "react";
import { Zap } from "lucide-react";
import { FX_PADS, FX_DURATIONS, playLayerEffect } from "./fxAudio.js";

// Manual FX PAD: Sameer's own hands on the effects. Layer pads synth
// over whatever is playing; volume pads (stutter/duck) call back into
// the host (YouTube player volume / remix deck gains). Keys 1-8.
export default function FxPad({ onVolumeEffect, onTrigger, disabled = false }) {
  const [fxVolume, setFxVolume] = useState(55);
  const [flash, setFlash] = useState(null);
  const flashTimer = useRef(null);
  const volumeRef = useRef(fxVolume);
  useEffect(() => { volumeRef.current = fxVolume; }, [fxVolume]);

  function trigger(pad) {
    if (disabled) return;
    if (pad.kind === "layer") playLayerEffect(pad.id, volumeRef.current);
    else if (onVolumeEffect) onVolumeEffect(pad.id, FX_DURATIONS[pad.id]);
    setFlash(pad.id);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), (FX_DURATIONS[pad.id] || 1) * 1000);
    if (onTrigger) onTrigger(pad);
  }
  const triggerRef = useRef(trigger);
  triggerRef.current = trigger;
  useEffect(() => {
    const onKey = (e) => {
      const el = e.target;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const pad = FX_PADS.find(p => p.key === e.key);
      if (pad) { e.preventDefault(); triggerRef.current(pad); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return <div className="fx-pad">
    <div className="fx-pad-head">
      <span><Zap size={13}/> FX PAD — YOUR HANDS, YOUR EFFECTS</span>
      <label className="fx-pad-volume">FX VOL
        <input type="range" min="0" max="100" value={fxVolume}
          onChange={e => setFxVolume(Number(e.target.value))} aria-label="Effects volume"/>
        <b>{fxVolume}%</b>
      </label>
    </div>
    <div className="fx-pad-grid">
      {FX_PADS.map(pad =>
        <button key={pad.id} disabled={disabled}
          className={`fx-pad-btn ${flash === pad.id ? "flash" : ""}`}
          onClick={() => trigger(pad)}
          title={`${pad.label} (key ${pad.key})`}>
          <b>{pad.label}</b><small>KEY {pad.key}</small>
        </button>)}
    </div>
    <p className="fx-pad-note">Tap a pad (or keys 1–8) — effects layer over the music instantly. AI auto-effects keep working; these are your override.</p>
  </div>;
}
