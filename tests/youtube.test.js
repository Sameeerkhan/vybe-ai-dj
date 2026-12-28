import { test } from "node:test";
import assert from "node:assert/strict";
import { parseYouTubeUrl, parseYouTubeLinks, dedupeYtQueue, ytTrack,
  ytMixDecision, chooseYtEffect, planYtTransition, ytVolumesAt, ytCuePoint } from "../src/youtube.js";
import { FX_PADS } from "../src/fxAudio.js";

test("parses watch, youtu.be, shorts, music and playlist URLs", () => {
  assert.deepEqual(parseYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    { videoId: "dQw4w9WgXcQ", playlistId: null });
  assert.deepEqual(parseYouTubeUrl("https://youtu.be/dQw4w9WgXcQ?t=42"),
    { videoId: "dQw4w9WgXcQ", playlistId: null });
  assert.equal(parseYouTubeUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ").videoId, "dQw4w9WgXcQ");
  assert.equal(parseYouTubeUrl("https://music.youtube.com/watch?v=dQw4w9WgXcQ").videoId, "dQw4w9WgXcQ");
  const pl = parseYouTubeUrl("https://www.youtube.com/playlist?list=PLabc1234567890XYZ");
  assert.equal(pl.playlistId, "PLabc1234567890XYZ"); assert.equal(pl.videoId, null);
  const both = parseYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc1234567890XYZ");
  assert.equal(both.videoId, "dQw4w9WgXcQ"); assert.equal(both.playlistId, "PLabc1234567890XYZ");
  assert.equal(parseYouTubeUrl("dQw4w9WgXcQ").videoId, "dQw4w9WgXcQ");
  assert.equal(parseYouTubeUrl("https://example.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(parseYouTubeUrl("not a link"), null);
  // Auto-generated RD mixes are not loadable playlists
  assert.equal(parseYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ").playlistId, null);
});

test("parses multiple pasted links and dedupes the queue", () => {
  const links = parseYouTubeLinks("https://youtu.be/aaaaaaaaaaa\nhttps://www.youtube.com/watch?v=bbbbbbbbbbb, junk");
  assert.equal(links.length, 2);
  const q = dedupeYtQueue([ytTrack("aaaaaaaaaaa"), ytTrack("bbbbbbbbbbb"), ytTrack("aaaaaaaaaaa")]);
  assert.deepEqual(q.map(t => t.videoId), ["aaaaaaaaaaa", "bbbbbbbbbbb"]);
});

test("quick mix fires at the fixed interval, full at the end", () => {
  assert.equal(ytMixDecision({ elapsed: 29, duration: 240, mixMode: "quick", mixAfterSeconds: 30 }).due, false);
  assert.equal(ytMixDecision({ elapsed: 30, duration: 240, mixMode: "quick", mixAfterSeconds: 30 }).due, true);
  assert.equal(ytMixDecision({ elapsed: 200, duration: 240, position: 200, mixMode: "full", crossfadeSeconds: 8 }).due, false);
  assert.equal(ytMixDecision({ elapsed: 232, duration: 240, position: 232, mixMode: "full", crossfadeSeconds: 8 }).due, true);
});

test("smart mix is structural, in-between, and varies strategy", () => {
  const strategies = new Set();
  for (let i = 0; i < 12; i++) {
    const d = ytMixDecision({ elapsed: 0, duration: 240, mixMode: "smart", trackId: `yt-t${i}`, setPosition: i });
    strategies.add(d.strategy);
    assert.ok(d.mixAt >= 35 && d.mixAt <= 140, `mixAt ${d.mixAt} in between`);
    assert.equal(d.due, false);
    const late = ytMixDecision({ elapsed: d.mixAt, duration: 240, mixMode: "smart", trackId: `yt-t${i}`, setPosition: i });
    assert.equal(late.due, true);
    assert.equal(late.strategy, d.strategy); // stable within a track
  }
  assert.ok(strategies.size >= 3, "strategy variety");
  // No consecutive repeat when previous is passed
  const a = ytMixDecision({ elapsed: 0, duration: 240, trackId: "yt-x", setPosition: 1 });
  const b = ytMixDecision({ elapsed: 0, duration: 240, trackId: "yt-y", setPosition: 2, previousStrategy: a.strategy });
  assert.notEqual(b.strategy, a.strategy);
  // Short video still mixes in between, not at the end
  const short = ytMixDecision({ elapsed: 0, duration: 120, trackId: "yt-s", setPosition: 0 });
  assert.ok(short.mixAt < 95);
});

test("cue point lands mid-song except Full Songs", () => {
  const track = ytTrack("aaaaaaaaaaa", "Song", 240);
  const cue = ytCuePoint({ track, mixMode: "smart", mode: "Party" });
  assert.ok(cue.seconds >= 5 && cue.seconds <= 100);
  assert.equal(ytCuePoint({ track, mixMode: "full" }).seconds, 0);
});

test("effect choice varies, never repeats, respects toggle", () => {
  const seen = new Set(); let prev = null;
  for (let i = 0; i < 16; i++) {
    const fx = chooseYtEffect({ trackId: `yt-${i}`, setPosition: i, previousEffect: prev });
    assert.notEqual(fx, prev);
    seen.add(fx); prev = fx;
  }
  assert.ok(seen.size >= 3);
  assert.equal(chooseYtEffect({ enabled: false }), null);
  const plan = planYtTransition({ mixMode: "smart", effectsEnabled: false });
  assert.equal(plan.effect, null);
  assert.ok(plan.seconds >= 3 && plan.seconds <= 12);
});

test("volume curve is equal-power with stutter/duck shaping", () => {
  const start = ytVolumesAt(0, { masterVolume: 80 });
  assert.equal(start.out, 80); assert.equal(start.into, 0);
  const end = ytVolumesAt(1, { masterVolume: 80 });
  assert.equal(end.out, 0); assert.equal(end.into, 80);
  const mid = ytVolumesAt(0.5, { masterVolume: 80 });
  assert.ok(mid.out > 50 && mid.into > 50); // equal power, no dip
  // Stutter gates chop the outgoing deck in the second half
  const chop = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map(p => ytVolumesAt(p, { effect: "stutter", masterVolume: 100 }).out);
  assert.ok(Math.min(...chop) < 20 && Math.max(...chop) > 50);
  // Duck dips outgoing earlier than plain curve
  assert.ok(ytVolumesAt(0.4, { effect: "duck", masterVolume: 100 }).out
    < ytVolumesAt(0.4, { masterVolume: 100 }).out);
});

test("FX pads cover keys 1-8 with layer + volume kinds", () => {
  assert.deepEqual(FX_PADS.map(p => p.key), ["1", "2", "3", "4", "5", "6", "7", "8"]);
  assert.ok(FX_PADS.some(p => p.id === "airhorn"));
  assert.ok(FX_PADS.filter(p => p.kind === "volume").map(p => p.id).join() === "stutter,duck");
});
