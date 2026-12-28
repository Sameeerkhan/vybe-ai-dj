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
