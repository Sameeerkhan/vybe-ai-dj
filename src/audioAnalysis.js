// Lightweight, client-side audio analysis. Estimates are advisory, not a certified DJ beat grid.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function analyseBuffer(buffer) {
  const sr = buffer.sampleRate;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const length = Math.min(buffer.length, sr * 90);
  const hop = 1024;
  const energies = [];
  for (let p = 0; p + hop < length; p += hop) {
    let e = 0;
    for (let i = 0; i < hop; i += 4) {
      let s = 0;
      for (const ch of channels) s += ch[p + i] / channels.length;
      e += s * s;
    }
    energies.push(Math.sqrt(e / (hop / 4)));
  }
  const flux = energies.map((v, i) => Math.max(0, v - (energies[i - 1] || 0)));
  const mean = flux.reduce((a, b) => a + b, 0) / Math.max(1, flux.length);
  const onset = flux.map(v => Math.max(0, v - mean * 0.8));
  const rate = sr / hop;
  let candidates = [];
  const minLag = Math.floor(rate * 60 / 180);
  const maxLag = Math.ceil(rate * 60 / 65);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let score = 0, normA = 0, normB = 0;
    for (let i = lag; i < onset.length; i++) {
      const a = onset[i], b = onset[i - lag];
      score += a * b; normA += a * a; normB += b * b;
    }
    const corr = score / Math.sqrt((normA * normB) || 1);
    candidates.push({ lag, corr });
  }
  candidates.sort((a, b) => b.corr - a.corr);
  let best = candidates[0];
  if (best) {
    // Prefer a musically plausible half/double-time interpretation when it is nearly as strong.
    const alternatives = candidates.filter(c => Math.abs(c.lag - best.lag * 2) <= 1 || Math.abs(c.lag * 2 - best.lag) <= 1);
    if (alternatives[0] && alternatives[0].corr > best.corr * 0.92) best = alternatives[0];
  }
  let bpm = best ? 60 * rate / best.lag : null;
  while (bpm && bpm < 70) bpm *= 2;
  while (bpm && bpm > 180) bpm /= 2;
  const confidence = best ? clamp(best.corr, 0, 1) : 0;

  // Goertzel-based chroma estimate across short windows; intentionally reports only a rough key guess.
  const noteNames = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const major = [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
  const minor = [6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  const chroma = new Array(12).fill(0);
  const mono = channels[0];
  const win = 4096;
  const freqs = [];
  for (let midi = 36; midi <= 84; midi++) {
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    if (f < sr / 2) freqs.push({ f, pc: midi % 12 });
  }
  const windows = Math.min(12, Math.max(1, Math.floor(length / (sr * 3))));
  for (let w = 0; w < windows; w++) {
    const start = Math.min(Math.max(0, Math.floor((w + 0.5) * length / windows) - win / 2), Math.max(0, length - win));
    for (const { f, pc } of freqs) {
      const omega = 2 * Math.cos(2 * Math.PI * f / sr);
      let q0 = 0, q1 = 0, q2 = 0;
      for (let n = 0; n < win && start + n < mono.length; n++) {
        const sample = mono[start + n] * (0.5 - 0.5 * Math.cos(2 * Math.PI * n / (win - 1)));
        q0 = omega * q1 - q2 + sample; q2 = q1; q1 = q0;
      }
      const power = q1 * q1 + q2 * q2 - omega * q1 * q2;
      chroma[pc] += Math.max(0, power);
    }
  }
  let key = null, keyScore = -Infinity;
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const [kind, profile] of [['major', major], ['minor', minor]]) {
      let score = 0;
      for (let i = 0; i < 12; i++) score += chroma[(i + tonic) % 12] * profile[i];
      if (score > keyScore) { keyScore = score; key = `${noteNames[tonic]} ${kind}`; }
    }
  }
  const total = chroma.reduce((a, b) => a + b, 0) || 1;
  const keyConfidence = clamp(keyScore / (total * 6.5), 0, 1);
  return { bpm: bpm ? Math.round(bpm) : null, bpmConfidence: Number(confidence.toFixed(2)), key, keyConfidence: Number(keyConfidence.toFixed(2)) };
}

export function tempoRatio(fromBpm, toBpm) {
  if (!fromBpm || !toBpm) return 1;
  return clamp(fromBpm / toBpm, 0.94, 1.06);
}
