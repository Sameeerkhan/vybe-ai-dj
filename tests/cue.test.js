import test from 'node:test';
import assert from 'node:assert/strict';
import { cuePoint, chooseCueStrategy, CUE_STRATEGIES, playedElapsed, effectiveDuration } from '../src/cue.js';

const party = { id:'p1', title:'Bollywood Party Remix', genre:'Electronic', sourceQuery:'bollywood remix', bpm:128, duration:240 };
const chill = { id:'c1', title:'Romantic Ballad', genre:'Pop', bpm:92, duration:240 };

test('party cue lands mid-track at the hook, not 0:00', () => {
  const c = cuePoint({ track: party, mixMode:'smart', mode:'Party', mood:'High energy', strategy:'first-hook' });
  assert.ok(c.seconds >= 28 && c.seconds <= 60, `cue ${c.seconds}`);
  assert.match(c.reasoning, /AI:/);
  assert.match(c.reasoning, /0:\d\d/);
  const q = cuePoint({ track: party, mixMode:'quick', mode:'Party', strategy:'first-hook' });
  assert.ok(q.seconds > 0);
});

test('full songs mode cues from the very top', () => {
  const c = cuePoint({ track: party, mixMode:'full', mode:'Party' });
  assert.equal(c.seconds, 0);
  assert.equal(c.strategy, 'full-start');
});

test('chill/romantic cues gentler and earlier than party', () => {
  const p = cuePoint({ track: party, mixMode:'smart', mode:'Party', mood:'High energy', strategy:'first-hook' });
  const c = cuePoint({ track: chill, mixMode:'smart', mode:'Chill', mood:'Romantic', strategy:'first-hook' });
  assert.ok(c.seconds < p.seconds, `${c.seconds} !< ${p.seconds}`);
  assert.ok(c.seconds <= 28);
  const gentle = cuePoint({ track: chill, mixMode:'smart', mode:'Chill', mood:'Romantic', strategy:'gentle-start' });
  assert.ok(gentle.seconds <= 16);
});

test('duration scaling: short tracks cue earlier, never near the end', () => {
  const short = cuePoint({ track:{...party, duration:100}, mixMode:'smart', mode:'Party', strategy:'second-drop' });
  assert.ok(short.seconds <= 45, `short cue ${short.seconds}`);
  assert.ok(100 - short.seconds >= 45);
  const tiny = cuePoint({ track:{...party, duration:75}, mixMode:'smart', mode:'Party', strategy:'second-drop' });
  assert.ok(tiny.seconds <= 30 && 75 - tiny.seconds >= 45);
  const long = cuePoint({ track:{...party, duration:420}, mixMode:'smart', mode:'Party', strategy:'second-drop' });
  assert.ok(long.seconds > short.seconds);
});

test('cue is phrase-aligned when BPM is known', () => {
  for (const strategy of CUE_STRATEGIES) {
    const c = cuePoint({ track: party, mixMode:'smart', mode:'Party', strategy });
    const phrase = 16 * 60 / party.bpm; // 4-bar phrase
    const ratio = c.seconds / phrase;
    assert.ok(Math.abs(ratio - Math.round(ratio)) < 0.02, `${strategy} cue ${c.seconds} not phrase-aligned`);
  }
  const noBpm = cuePoint({ track:{...party, bpm:null}, mixMode:'smart', mode:'Party', strategy:'first-hook' });
  assert.ok(noBpm.seconds > 0);
});

test('cue strategy varies and never repeats the previous transition', () => {
  const seen = new Set();
  let prev = null;
  for (let i = 0; i < 32; i++) {
    const s = chooseCueStrategy({ trackId:`cue-track-${i*3}`, setPosition:i, mode:'Party', previousCueStrategy:prev });
    assert.ok(CUE_STRATEGIES.includes(s));
    assert.notEqual(s, prev);
    seen.add(s); prev = s;
  }
  assert.ok(seen.size >= 3, [...seen].join(','));
  // stable within a track
  assert.equal(
    chooseCueStrategy({ trackId:'x', setPosition:2, mode:'Party' }),
    chooseCueStrategy({ trackId:'x', setPosition:2, mode:'Party' }));
  // strategies cue at distinct depths
  const depths = CUE_STRATEGIES.map(strategy =>
    cuePoint({ track: party, mixMode:'smart', mode:'Party', strategy }).seconds);
  assert.ok(depths[1] > depths[0] && depths[0] > depths[2] && depths[2] > depths[3], depths.join(','));
});

test('played clock accounts for cue offset', () => {
  assert.equal(playedElapsed(122, 42), 80);
  assert.equal(playedElapsed(30, 42), 0);
  assert.equal(effectiveDuration(240, 42), 198);
  assert.equal(effectiveDuration(0, 42), 0);
});
