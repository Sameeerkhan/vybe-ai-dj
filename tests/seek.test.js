import test from 'node:test';
import assert from 'node:assert/strict';
import { clampSeekTarget, endSeekTarget, seekPlan } from '../src/seek.js';

test('clampSeekTarget: relative +10/+30 jumps clamp at track end', () => {
  assert.equal(clampSeekTarget({ currentTime: 20, delta: 10, duration: 210 }), 30);
  assert.equal(clampSeekTarget({ currentTime: 200, delta: 30, duration: 210 }), 209.75);
  assert.equal(clampSeekTarget({ currentTime: 5, delta: -10, duration: 210 }), 0);
});

test('clampSeekTarget: absolute scrub target wins, unknown duration passes through', () => {
  assert.equal(clampSeekTarget({ currentTime: 20, delta: 30, target: 95, duration: 210 }), 95);
  assert.equal(clampSeekTarget({ currentTime: 20, delta: 30, duration: 0 }), 50); // stream metadata not loaded
  assert.equal(clampSeekTarget({ currentTime: 20, target: NaN, duration: 210 }), 20);
});

test('endSeekTarget lands just before the end-of-track crossfade', () => {
  assert.equal(endSeekTarget({ duration: 210, crossfadeSeconds: 8 }), 201);
  assert.equal(endSeekTarget({ duration: 0 }), null);
  assert.ok(endSeekTarget({ duration: 20, crossfadeSeconds: 8 }) >= 0);
});

test('seekPlan recomputes fast-mix countdown from the new position', () => {
  // 120 BPM, mixAfter 45 -> phrase-aligned mix point at 48s
  const base = { duration: 210, bpm: 120, fastMix: true, mixAfterSeconds: 45, crossfadeSeconds: 8 };
  assert.deepEqual(
    (({ mixAt, nextMixIn, mixDue }) => ({ mixAt, nextMixIn, mixDue }))(seekPlan({ ...base, elapsed: 40 })),
    { mixAt: 48, nextMixIn: 8, mixDue: false }
  );
  // fast-forwarded past the mix point -> mix is due now
  const past = seekPlan({ ...base, elapsed: 80 });
  assert.equal(past.mixDue, true);
  assert.equal(past.nextMixIn, 0);
  // seeked backwards -> countdown grows again
  assert.equal(seekPlan({ ...base, elapsed: 10 }).nextMixIn, 38);
});

test('seekPlan: full-songs mode counts down to end crossfade; short tracks too', () => {
  const full = seekPlan({ elapsed: 100, duration: 210, bpm: 120, fastMix: false, crossfadeSeconds: 8 });
  assert.equal(full.mixAt, 201);
  assert.equal(full.nextMixIn, 101);
  assert.equal(full.mixDue, false);
  const short = seekPlan({ elapsed: 40, duration: 52, bpm: 120, fastMix: true, mixAfterSeconds: 45, crossfadeSeconds: 8 });
  assert.equal(short.tooShort, true);
  assert.equal(short.mixAt, 43); // end crossfade instead of the 48s mix point
  assert.equal(short.nextMixIn, 3);
});

test('seekPlan smart mode: hook-window estimate, not the quick timer, not song end', () => {
  const smart = seekPlan({ elapsed: 45, duration: 210, bpm: 124, mixMode: 'smart', mode: 'Party', crossfadeSeconds: 8 });
  assert.equal(smart.mixMode, 'smart');
  assert.equal(smart.mixDue, false);
  assert.ok(smart.mixAt >= 50 && smart.mixAt <= 125); // varied smart window, in between — not 30s, not song end
  assert.ok(smart.nextMixIn > 5);
  const late = seekPlan({ elapsed: 190, duration: 210, bpm: 124, mixMode: 'smart', mode: 'Party', crossfadeSeconds: 8 });
  assert.equal(late.mixDue, true); // seeked into outro zone -> mix now
  const quick = seekPlan({ elapsed: 45, duration: 210, bpm: 124, mixMode: 'quick', mixAfterSeconds: 45, crossfadeSeconds: 8 });
  assert.equal(quick.mixMode, 'quick');
  assert.ok(quick.mixAt < 60);
});
