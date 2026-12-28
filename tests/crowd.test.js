import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCrowdFeedback, crowdState, crowdMixShift, pickShout,
  mashupEligible, harmonicLabel, loopRollPlan, requestSlotIndex, isRomantic, romanticTransition } from "../src/crowd.js";
import { smartMixDecision, scoreCandidate } from "../src/aiDj.js";
import { ytMixDecision, planYtTransition, ytVolumesAt, ytCuePoint, ytTrack } from "../src/youtube.js";
import { parseBrief } from "../src/brief.js";

test("crowd feedback heats/cools and shifts mix timing", () => {
  assert.equal(crowdState(applyCrowdFeedback(55, "hot")), "hot");
  assert.equal(crowdState(applyCrowdFeedback(55, "cold")), "cold");
  assert.ok(crowdMixShift(90).target > 0);
  assert.ok(crowdMixShift(20).target < 0);
  const hot = smartMixDecision({ elapsed: 0, duration: 240, bpm: 128, crowdHeat: 90, trackId: "a" });
  const cold = smartMixDecision({ elapsed: 0, duration: 240, bpm: 128, crowdHeat: 15, trackId: "a" });
  assert.ok(hot.mixAt > cold.mixAt, "hot holds longer than cold");
  const ytHot = ytMixDecision({ elapsed: 0, duration: 240, crowdHeat: 90, trackId: "yt-a" });
  const ytCold = ytMixDecision({ elapsed: 0, duration: 240, crowdHeat: 15, trackId: "yt-a" });
  assert.ok(ytHot.mixAt > ytCold.mixAt);
});

test("voice shouts are occasional, varied, toggleable", () => {
  assert.equal(pickShout({ enabled: false, frequency: 1 }), null);
  assert.equal(pickShout({ frequency: 0 }), null);
  const lines = new Set(); let shouted = 0;
  for (let i = 0; i < 40; i++) {
    const l = pickShout({ trackId: `t${i}`, setPosition: i, frequency: 0.35 });
    if (l) { shouted++; lines.add(l); }
  }
  assert.ok(shouted > 3 && shouted < 35, `occasional: ${shouted}/40`);
  assert.ok(lines.size >= 3);
});

test("harmonic mixing is a hard-ish factor with labels", () => {
  const cur = { id: "c", title: "Cur", artist: "A", genre: "Bollywood", language: "Hindi", bpm: 128, key: "A minor", duration: 240 };
  const same = { ...cur, id: "s", title: "Same" };
  const compat = { ...cur, id: "k", title: "Compat", key: "E minor" };
  const clash = { ...cur, id: "x", title: "Clash", key: "F♯ major" };
  assert.ok(scoreCandidate(same, cur, {}) > scoreCandidate(compat, cur, {}));
  assert.ok(scoreCandidate(compat, cur, {}) > scoreCandidate(clash, cur, {}));
  assert.match(harmonicLabel(cur, same), /same key/);
  assert.match(harmonicLabel(cur, compat), /Camelot match/);
});

test("mashup only when BPM/key compatible; loop roll shrinks", () => {
  const cur = { bpm: 128, key: "A minor" };
  assert.equal(mashupEligible(cur, { bpm: 130, key: "E minor" }).ok, true);
  assert.equal(mashupEligible(cur, { bpm: 145, key: "A minor" }).ok, false);
  assert.equal(mashupEligible(cur, { bpm: 128, key: "F♯ major" }).ok, false);
  assert.equal(mashupEligible(cur, { bpm: 128, key: "A minor" }, { enabled: false }).ok, false);
  const roll = loopRollPlan({ bpm: 120 });
  assert.deepEqual(roll.loops.map(l => l.bars), [2, 1, 0.5, 0.25]);
  assert.ok(roll.totalSeconds > 5 && roll.totalSeconds < 9);
  // Mashup volume curve keeps both decks audible mid-transition
  const mid = ytVolumesAt(0.5, { masterVolume: 100, mashup: true });
  assert.ok(mid.out > 85 && mid.into > 85);
});

test("request slotting follows crowd heat", () => {
  assert.equal(requestSlotIndex({ heat: 15, queueLength: 5 }), 0);
  assert.equal(requestSlotIndex({ heat: 55, queueLength: 5 }), 1);
  assert.equal(requestSlotIndex({ heat: 90, queueLength: 5 }), 2);
  assert.equal(requestSlotIndex({ heat: 90, queueLength: 1 }), 1);
});

test("romantic/slow: gentle transitions, no aggressive effects/shouts, gentle cue, longer play", () => {
  assert.equal(isRomantic({ mood: "Romantic" }), true);
  assert.equal(isRomantic({ brief: parseBrief("slow romantic songs, date night") }), true);
  assert.equal(isRomantic({ brief: parseBrief("purane gaane chalao") }), true);
  assert.equal(isRomantic({ mood: "High energy", brief: parseBrief("full party") }), false);
  const rt = romanticTransition({ baseSeconds: 8 });
  assert.ok(rt.seconds >= 10 && rt.aggressive === false && rt.shouts === false);
  for (let i = 0; i < 10; i++) {
    const plan = planYtTransition({ romantic: true, trackId: `yt-r${i}`, setPosition: i,
      previousEffect: i % 2 ? "duck" : "whoosh" });
    assert.ok(["duck", "whoosh"].includes(plan.effect), `gentle effect ${plan.effect}`);
    assert.ok(plan.seconds >= 10, "long gentle crossfade");
  }
  // Gentle cue, not deep drop cue
  const track = ytTrack("aaaaaaaaaaa", "Slow Song", 300);
  const cue = ytCuePoint({ track, mixMode: "smart", mode: "Chill", mood: "Romantic" });
  assert.ok(cue.seconds <= 30, `gentle cue ${cue.seconds}`);
  // Longer play per song in Smart Mix
  const romantic = smartMixDecision({ elapsed: 0, duration: 300, bpm: 90, mode: "Chill", mood: "Romantic", trackId: "r1" });
  const party = smartMixDecision({ elapsed: 0, duration: 300, bpm: 128, mode: "Party", mood: "High energy", trackId: "r1" });
  assert.ok(romantic.mixAt > party.mixAt);
  // Crowd feedback still shifts romantic timing
  const hot = ytMixDecision({ elapsed: 0, duration: 300, mode: "Chill", mood: "Romantic", crowdHeat: 90, trackId: "yt-r" });
  const cold = ytMixDecision({ elapsed: 0, duration: 300, mode: "Chill", mood: "Romantic", crowdHeat: 15, trackId: "yt-r" });
  assert.ok(hot.mixAt > cold.mixAt);
});
