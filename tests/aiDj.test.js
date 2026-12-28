import test from 'node:test';
import assert from 'node:assert/strict';
import { pickNextTrack, planCrossfade, targetBpm, scoreCandidate } from '../src/aiDj.js';

const ctx = { mode:'Party', mood:'High energy', genres:['Bollywood'], langs:['Hindi'], playedIds:[], recentArtists:[], progress:0.5 };
const cur = { id:'a', title:'Current', artist:'X', bpm:124, key:'A minor', genre:'Electronic', language:'Hindi', duration:210, fit:8 };

test('brain picks close-BPM, same-key track and explains itself', () => {
  const cands = [
    { id:'b', title:'Smooth Next', artist:'Y', bpm:126, key:'A minor', genre:'Electronic', language:'Hindi', duration:200, fit:8, sourceQuery:'bollywood remix' },
    { id:'c', title:'Far Jump', artist:'Z', bpm:90, key:'C major', genre:'Ambient', language:'English', duration:200, fit:8 }
  ];
  const pick = pickNextTrack(cands, cur, ctx);
  assert.equal(pick.track.id, 'b');
  assert.match(pick.reasoning, /AI:/);
  assert.match(pick.reasoning, /124→126 BPM/);
});

test('brain never repeats played tracks and spaces artists', () => {
  const cands = [
    { id:'a', title:'Played', artist:'X', bpm:124, key:'A minor', genre:'Electronic', language:'Hindi', duration:200, fit:10 },
    { id:'d', title:'Same Artist', artist:'X', bpm:125, key:'A minor', genre:'Electronic', language:'Hindi', duration:200, fit:10 },
    { id:'e', title:'Fresh Artist', artist:'W', bpm:125, key:'A minor', genre:'Electronic', language:'Hindi', duration:200, fit:9 }
  ];
  const pick = pickNextTrack(cands, cur, { ...ctx, playedIds:['a'], recentArtists:['X'] });
  assert.equal(pick.track.id, 'e');
  assert.equal(scoreCandidate(cands[0], cur, { ...ctx, playedIds:['a'] }), -Infinity);
});

test('crossfade plan: close tempos blend longer, tempo sync within limits', () => {
  const close = planCrossfade(cur, { bpm:126 }, { baseSeconds:8, mode:'Party' });
  const far = planCrossfade(cur, { bpm:100 }, { baseSeconds:8, mode:'Party' });
  assert.ok(close.seconds > far.seconds);
  assert.ok(close.playbackRate >= 0.94 && close.playbackRate <= 1.06);
  assert.match(close.reasoning, /crossfading/);
  assert.ok(targetBpm({ mode:'Festival', mood:'High energy', progress:0.5 }) > targetBpm({ mode:'Chill', mood:'Romantic', progress:0.5 }));
});

import { defaultFastMix, fastMixPoint, shouldFastMix, planFastTransition } from '../src/aiDj.js';

test('fast mix defaults: Party/Festival on, Chill full songs', () => {
  assert.equal(defaultFastMix('Party'), true);
  assert.equal(defaultFastMix('Festival'), true);
  assert.equal(defaultFastMix('Chill'), false);
});

test('fast mix point aligns to 8-bar phrase after minimum play time', () => {
  // 120 BPM: beat=0.5s, 32 beats=16s; min 45s -> 3 phrases = 48s, 24 bars
  const p = fastMixPoint({ bpm: 120, minSeconds: 45 });
  assert.equal(p.seconds, 48);
  assert.equal(p.bars, 24);
  // slider clamped 20-90, no BPM falls back to seconds
  assert.equal(fastMixPoint({ bpm: null, minSeconds: 500 }).seconds, 90);
  assert.equal(fastMixPoint({ bpm: null, minSeconds: 5 }).seconds, 20);
});

test('shouldFastMix fires at mix point, not before, not when off/short track', () => {
  const base = { duration: 210, bpm: 120, fastMix: true, mixAfterSeconds: 45, crossfadeSeconds: 8 };
  assert.equal(shouldFastMix({ ...base, elapsed: 47 }).due, false);
  assert.equal(shouldFastMix({ ...base, elapsed: 48 }).due, true);
  assert.equal(shouldFastMix({ ...base, elapsed: 100, fastMix: false }).due, false);
  assert.equal(shouldFastMix({ ...base, elapsed: 48, duration: 52 }).due, false); // too short, end-fade handles
});

test('fast transition plan: echo-out, filter sweep, tighter fade, explains', () => {
  const plan = planFastTransition(cur, { bpm: 126 }, { baseSeconds: 8, mode: 'Party', barsPlayed: 24 });
  assert.equal(plan.echoOut, true);
  assert.equal(plan.filterSweep, true);
  assert.ok(plan.seconds <= 8);
  assert.match(plan.reasoning, /fast mix — 24 bars played, echoing out/);
  assert.match(plan.reasoning, /next track 126 BPM/);
});

import { MIX_MODES, defaultMixMode, normalizeMixMode, smartMixDecision, summarizeEnergy, analyzeEnergy, planSmartTransition, alignToPhrase, recognisableScore } from '../src/aiDj.js';

// Energy arcs (1 sample/sec). Hook arc: build, hook/drop peak 55-85s, dip after.
const arc = (until, fn) => { const o=[]; for(let t=0;t<=until;t++) o.push({t, level: fn(t)}); return o; };
const hookArc = (until) => arc(until, t => t < 40 ? 0.25 + t*0.008 : t < 85 ? 0.9 : 0.32);
const smartBase = { duration: 210, bpm: 124, mode: 'Party', crossfadeSeconds: 8, nextBpm: 128, strategy: 'hook-payoff', trackId: 'legacy' };

test('mix modes: smart default, quick ~30s and full optional — his choice', () => {
  assert.deepEqual(MIX_MODES, ['smart', 'quick', 'full']);
  assert.equal(defaultMixMode(), 'smart');
  assert.equal(normalizeMixMode('quick'), 'quick');
  assert.equal(normalizeMixMode('full'), 'full');
  assert.equal(normalizeMixMode('bogus'), 'smart');
});

test('smart hook window: mixes in between (~60-100s Party), not 30s, not song end', () => {
  const d45 = smartMixDecision({ ...smartBase, elapsed: 45, energySamples: hookArc(45) });
  assert.equal(d45.due, false);
  assert.ok(d45.target >= 70 && d45.target <= 100, `target ${d45.target}`);
  assert.ok(d45.latest <= 120 && d45.latest < 210 - 60);
  // structural (no energy): due at hook target, well before end
  const atTarget = smartMixDecision({ ...smartBase, elapsed: d45.target });
  assert.equal(atTarget.due, true);
  assert.equal(atTarget.state, 'hook-payoff');
  assert.match(atTarget.reason, /hook/);
  const chill = smartMixDecision({ ...smartBase, mode: 'Chill', mood: 'Romantic', elapsed: 60 });
  assert.ok(chill.target > d45.target + 30); // chill/romantic longer
});

test('smart holds through build and hook peak — crowd enjoys it', () => {
  const build = smartMixDecision({ ...smartBase, elapsed: 38, energySamples: arc(38, t => 0.2 + t*0.012) });
  assert.equal(build.due, false);
  assert.match(build.reason, /build rising|reading the vibe|hook landing|chorus hitting|tension climbing|riser/);
  const peak = smartMixDecision({ ...smartBase, elapsed: 75, energySamples: hookArc(75) });
  assert.equal(peak.due, false);
  assert.equal(peak.state, 'peak');
  assert.match(peak.reason, /hook landing|chorus hitting|sing|drop delivered|peak energy/);
});

test('smart mixes right after hook payoff when energy dips, at a phrase', () => {
  const dip = smartMixDecision({ ...smartBase, elapsed: 95, energySamples: hookArc(95) });
  assert.equal(dip.state, 'dip');
  assert.match(dip.reason, /hook done|payoff delivered|chorus had|energy settling/);
  assert.match(dip.reason, /124→128 BPM/);
  const atPoint = smartMixDecision({ ...smartBase, elapsed: dip.mixAt, energySamples: hookArc(Math.floor(dip.mixAt)) });
  assert.equal(atPoint.due, true);
  const phrase = 16 * 60 / 124; // 4-bar phrase
  assert.ok(Math.abs(dip.mixAt / phrase - Math.round(dip.mixAt / phrase)) < 1e-9);
});

test('smart rescues a flat track early to save the floor', () => {
  const flat = arc(50, () => 0.12);
  const d = smartMixDecision({ ...smartBase, elapsed: 50, energySamples: flat });
  assert.equal(d.state, 'rescue');
  assert.match(d.reason, /floor cooling|not connecting|energy's flat|drifting/);
  assert.ok(d.mixAt < 70); // earlier than hook target
  const atPoint = smartMixDecision({ ...smartBase, elapsed: d.mixAt, energySamples: arc(Math.floor(d.mixAt), () => 0.12) });
  assert.equal(atPoint.due, true);
});

test('smart holds through a second build instead of mixing into it', () => {
  // peak 40-65, dip 65-85, rising again 85-105
  const samples = arc(105, t => t < 40 ? 0.3 : t < 65 ? 0.9 : t < 85 ? 0.3 : 0.3 + (t-85)*0.025);
  const d = smartMixDecision({ ...smartBase, elapsed: 105, energySamples: samples });
  assert.equal(d.due, false);
  assert.equal(d.state, 'second-build');
  assert.match(d.reason, /second build|another lift|rebuild/);
});

test('smart never waits for song end even if peak never dips', () => {
  const loud = arc(200, () => 0.9);
  const d = smartMixDecision({ ...smartBase, elapsed: 140, energySamples: loud });
  assert.equal(d.due, true);
  assert.ok(d.mixAt < 160);
});

test('analyzeEnergy phases: build/peak/dip/flat/second-build', () => {
  assert.equal(analyzeEnergy(hookArc(75), 75).phase, 'peak');
  assert.equal(analyzeEnergy(hookArc(100), 100).phase, 'dip');
  assert.equal(analyzeEnergy(arc(50, () => 0.12), 50).phase, 'flat');
  assert.equal(summarizeEnergy([{ t: 0, level: 0.5 }], 10), null);
  assert.equal(alignToPhrase(50, 120), 64);
});

test('vibe continuity: ±4 BPM, same language/family, no two low-energy in a row', () => {
  const cands = [
    { id:'v1', title:'Bollywood Mashup Anthem', artist:'Y', bpm:127, key:'E minor', genre:'Electronic', language:'Hindi', duration:200, fit:8, sourceQuery:'bollywood mashup', playCount:9000 },
    { id:'v2', title:'Far English Ballad', artist:'Z', bpm:100, key:'C major', genre:'Ambient', language:'English', duration:200, fit:8 }
  ];
  const pick = pickNextTrack(cands, cur, { ...ctx, mixMode:'smart' });
  assert.equal(pick.track.id, 'v1');
  assert.match(pick.reasoning, /compatible key|same Hindi vibe|recognisable hook/);
  assert.ok(recognisableScore(cands[0]) > recognisableScore(cands[1]));
  const low = { id:'l', title:'Slow', artist:'Q', bpm:95, key:'A minor', genre:'Electronic', language:'Hindi', duration:200, fit:9 };
  const lift = { id:'h', title:'Lift', artist:'R', bpm:126, key:'A minor', genre:'Electronic', language:'Hindi', duration:200, fit:8 };
  assert.equal(pickNextTrack([low, lift], cur, { ...ctx, previousWasLowEnergy:true }).track.id, 'h');
});

test('smart transition: punchy when high energy, smooth when romantic', () => {
  const punchy = planSmartTransition(cur, { bpm: 128 }, { baseSeconds: 8, mode: 'Party', phase: 'dip', decisionReason: 'AI: hook done, energy easing — mixing into the next anthem, 124→128 BPM' });
  assert.equal(punchy.echoOut, true);
  assert.ok(punchy.seconds <= 6);
  assert.match(punchy.reasoning, /hook done/);
  const smooth = planSmartTransition(cur, { bpm: 120 }, { baseSeconds: 8, mode: 'Chill', mood: 'Romantic' });
  assert.ok(smooth.seconds >= 8);
});

import { SMART_STRATEGIES, chooseSmartStrategy, smartLine } from '../src/aiDj.js';

test('smart strategy varies across tracks and is stable within a track', () => {
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const a = chooseSmartStrategy({ trackId: `track-${i}`, setPosition: i, mode: 'Party' });
    const b = chooseSmartStrategy({ trackId: `track-${i}`, setPosition: i, mode: 'Party' });
    assert.equal(a, b); // stable seed, no per-tick jitter
    assert.ok(SMART_STRATEGIES.includes(a));
    seen.add(a);
  }
  assert.ok(seen.size >= 3, `expected variety, got ${[...seen]}`);
});

test('smart never repeats the previous track strategy', () => {
  for (const prev of SMART_STRATEGIES) {
    for (let i = 0; i < 30; i++) {
      const s = chooseSmartStrategy({ trackId: `t-${prev}-${i}`, setPosition: i, mode: 'Party', previousStrategy: prev });
      assert.notEqual(s, prev);
    }
  }
  // Simulated set: consecutive strategies always differ.
  let prev = null;
  for (let i = 0; i < 24; i++) {
    const s = chooseSmartStrategy({ trackId: `set-track-${i * 7}`, setPosition: i, mode: 'Festival', previousStrategy: prev });
    assert.notEqual(s, prev);
    prev = s;
  }
});

test('smart strategies mix at different points (not hook landing every time)', () => {
  const base = { duration: 240, bpm: 124, mode: 'Party', crossfadeSeconds: 8, nextBpm: 128, trackId: 'same-track', setPosition: 3 };
  const targets = {};
  for (const strategy of SMART_STRATEGIES) {
    const d = smartMixDecision({ ...base, elapsed: 10, strategy });
    assert.equal(d.strategy, strategy);
    targets[strategy] = d.target;
  }
  assert.ok(targets['pre-hook-twist'] < targets['early-chorus'], JSON.stringify(targets));
  assert.ok(targets['early-chorus'] < targets['hook-payoff'], JSON.stringify(targets));
  assert.ok(targets['hook-payoff'] < targets['ride-second-drop'], JSON.stringify(targets));
  assert.ok(targets['pre-hook-twist'] >= 40 && targets['ride-second-drop'] < 150);
});

test('pre-hook twist cuts before the hook payoff instead of holding for it', () => {
  const base = { duration: 240, bpm: 124, mode: 'Party', crossfadeSeconds: 8, nextBpm: 128, trackId: 'twist', strategy: 'pre-hook-twist' };
  const early = smartMixDecision({ ...base, elapsed: 20, energySamples: hookArc(20) });
  assert.equal(early.due, false);
  assert.match(early.reason, /teasing|twist|expected hook/);
  const planned = smartMixDecision({ ...base, elapsed: early.target, energySamples: hookArc(Math.floor(early.target)) });
  const at = smartMixDecision({ ...base, elapsed: planned.mixAt, energySamples: hookArc(Math.floor(planned.mixAt)) });
  assert.equal(at.due, true);
  assert.equal(at.state, 'pre-hook-twist');
  assert.ok(at.mixAt < 85); // before classic hook-payoff target
});

test('ride-second-drop holds longer than hook payoff; early-chorus goes sooner', () => {
  const base = { duration: 240, bpm: 124, mode: 'Party', crossfadeSeconds: 8, trackId: 'ride' };
  const ride = smartMixDecision({ ...base, elapsed: 80, strategy: 'ride-second-drop', energySamples: hookArc(80) });
  assert.equal(ride.due, false);
  const earlyPlan = smartMixDecision({ ...base, elapsed: 80, strategy: 'early-chorus', energySamples: hookArc(80) });
  assert.ok(earlyPlan.mixAt < ride.target);
  const early = smartMixDecision({ ...base, elapsed: earlyPlan.mixAt, strategy: 'early-chorus', energySamples: hookArc(Math.floor(earlyPlan.mixAt)) });
  assert.equal(early.due, true);
});

test('reasoning copy rotates instead of repeating hook-landing every time', () => {
  const lines = new Set();
  for (let i = 0; i < 24; i++) lines.add(smartLine('peak', i * 131));
  assert.ok(lines.size >= 3, [...lines].join(' | '));
  const reasons = new Set();
  for (let i = 0; i < 16; i++) {
    const d = smartMixDecision({ duration: 240, bpm: 124, mode: 'Party', elapsed: 75,
      trackId: `copy-${i}`, setPosition: i, strategy: 'hook-payoff', energySamples: hookArc(75) });
    reasons.add(d.reason);
  }
  assert.ok(reasons.size >= 2, [...reasons].join(' | '));
});
