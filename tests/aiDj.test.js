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
