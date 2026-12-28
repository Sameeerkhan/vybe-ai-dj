import test from "node:test";
import assert from "node:assert/strict";
import { parseBrief, applyBriefToSelection, passesBrief, briefTrackScore, briefArcBpm } from "../src/brief.js";
import { buildQueries } from "../src/audius.js";
import { targetBpm, smartMixDecision, pickNextTrack } from "../src/aiDj.js";

test("energy arcs: slow start then peak, full power, chill", () => {
  assert.equal(parseBrief("starts slow then peak").arc.id, "slow-peak");
  assert.equal(parseBrief("slow start big finish").arc.id, "slow-peak");
  assert.equal(parseBrief("full power from start").arc.id, "peak");
  assert.equal(parseBrief("chill throughout").arc.id, "chill");
  assert.equal(parseBrief("build up slowly").arc.id, "slow-peak");
  const slow = parseBrief("starts slow then peak");
  assert.ok(briefArcBpm(slow, 0) < briefArcBpm(slow, 0.5));
  assert.ok(briefArcBpm(slow, 0.5) < briefArcBpm(slow, 1));
  assert.ok(targetBpm({ brief: slow, progress: 0 }) < targetBpm({ brief: slow, progress: 1 }));
});

test("Hinglish: shuru slow phir full party, sirf Punjabi chalao", () => {
  const p = parseBrief("shuru slow phir full party, sirf Punjabi chalao");
  assert.equal(p.arc.id, "slow-peak");
  assert.deepEqual(p.onlyLanguages, ["Punjabi"]);
  assert.ok(p.onlyGenres.includes("Punjabi"));
  assert.ok(p.chips.some(c => /Only Punjabi/.test(c)));
  const eff = applyBriefToSelection({ genres: ["Bollywood", "EDM"], langs: ["Hindi", "English"] }, p);
  assert.deepEqual(eff.langs, ["Punjabi"]); // brief wins over Shape your sound
});

test("eras: 90s, 2000s, retro, latest drive queries", () => {
  assert.equal(parseBrief("90s Bollywood").era.id, "90s");
  assert.equal(parseBrief("2000s ke gaane").era.id, "2000s");
  assert.equal(parseBrief("old is gold classics").era.id, "retro");
  assert.equal(parseBrief("latest trending songs").era.id, "latest");
  assert.ok(parseBrief("90s Bollywood").queries.some(q => q.includes("90s")));
});

test("occasions: wedding, gym, breakup, sufi night hint mood/mode", () => {
  const w = parseBrief("shaadi ke liye sangeet set");
  assert.equal(w.occasion.id, "wedding");
  assert.equal(w.moodHint, "Feel-good wedding");
  assert.equal(parseBrief("gym workout beast mode").occasion.id, "gym");
  assert.equal(parseBrief("breakup sad songs").occasion.id, "breakup");
  assert.equal(parseBrief("sufi night").occasion.id, "sufi-night");
  assert.equal(parseBrief("long drive road trip").occasion.id, "road-trip");
});

test("exclusions and only/more/less are hard filters and boosts", () => {
  const p = parseBrief("only Punjabi, no sad songs, no EDM, more Bollywood less English");
  assert.ok(p.excludeGenres.includes("EDM"));
  assert.ok(p.excludeTerms.includes("sad"));
  assert.ok(p.boosts.Bollywood > 0 && p.boosts.English < 0);
  assert.equal(passesBrief({ title: "Sad Punjabi", artist: "X", genre: "Punjabi", language: "Punjabi" }, p), false);
  assert.equal(passesBrief({ title: "Punjabi Club", artist: "X", genre: "Punjabi", language: "Punjabi" }, p), true);
  assert.equal(passesBrief({ title: "Hindi Party", artist: "X", genre: "Bollywood", language: "Hindi" }, p), false);
  assert.equal(passesBrief({ title: "Punjabi EDM Drop", artist: "X", genre: "EDM", language: "Punjabi" }, p), false);
  const noSlow = parseBrief("avoid slow songs");
  assert.equal(passesBrief({ title: "Chill", artist: "X", genre: "House", language: "English", bpm: 92 }, noSlow), false);
  assert.equal(passesBrief({ title: "Banger", artist: "X", genre: "House", language: "English", bpm: 128 }, noSlow), true);
});

test("artist mentions: known names and play/like patterns", () => {
  assert.ok(parseBrief("play Arijit Singh and Diljit Dosanjh").artists.includes("Arijit Singh"));
  assert.ok(parseBrief("songs of Karan Aujla").artists.includes("Karan Aujla"));
  assert.ok(parseBrief("Diljit ke gaane chalao").artists.some(a => /Diljit/.test(a)));
  const p = parseBrief("more like AP Dhillon");
  assert.ok(p.artists.includes("AP Dhillon"));
  assert.ok(p.queries.some(q => q.includes("ap dhillon")));
  const hit = { title: "Excuses Remix", artist: "AP Dhillon", genre: "Punjabi", language: "Punjabi" };
  const miss = { title: "Random", artist: "Someone", genre: "Punjabi", language: "Punjabi" };
  assert.ok(briefTrackScore(hit, p) > briefTrackScore(miss, p));
});

test("tempo and duration: explicit BPM, fast/slow, minutes and hours", () => {
  assert.equal(parseBrief("keep it at 128 BPM").targetBpm, 128);
  assert.equal(parseBrief("fast high BPM bangers").tempo, "fast");
  assert.equal(parseBrief("30 minute set").durationMinutes, 30);
  assert.equal(parseBrief("1 hour party").durationMinutes, 60);
  assert.equal(parseBrief("dedh ghanta chalao").durationMinutes, 90);
  assert.equal(parseBrief("aadha ghanta").durationMinutes, 30);
  const eff = applyBriefToSelection({ duration: "45" }, parseBrief("1 hour set"));
  assert.equal(eff.durationMinutes, 60); // brief duration wins
});

test("chips summary reads like the DJ understood", () => {
  const p = parseBrief("shuru slow phir full party, 90s Bollywood wedding set, no sad songs, 1 hour");
  assert.match(p.summary, /Slow start/);
  assert.match(p.summary, /90s/);
  assert.match(p.summary, /Wedding/);
  assert.match(p.summary, /No sad songs/);
  assert.match(p.summary, /60 min/);
});

test("brief queries come first in buildQueries; exclusions leave selection", () => {
  const q = buildQueries({ djId: "desi", genres: ["EDM"], langs: ["English"], mood: "High energy", mode: "Party",
    brief: "only Punjabi, no EDM, play Diljit Dosanjh" });
  assert.ok(q[0].includes("diljit"));
  assert.ok(q.some(x => x.includes("punjabi")));
});

test("brief patience changes Smart Mix timing; sequencing respects exclusions", () => {
  const patient = parseBrief("starts slow, chill throughout");
  const snappy = parseBrief("full power from start, fast bangers");
  const a = smartMixDecision({ elapsed: 10, duration: 300, bpm: 124, brief: patient, trackId: "t1" });
  const b = smartMixDecision({ elapsed: 10, duration: 300, bpm: 124, brief: snappy, trackId: "t1" });
  assert.ok(a.target > b.target);
  const p = parseBrief("only Punjabi, no sad songs");
  const pick = pickNextTrack([
    { id: "1", title: "Sad Hindi", artist: "A", genre: "Bollywood", language: "Hindi", bpm: 124 },
    { id: "2", title: "Punjabi Club", artist: "B", genre: "Punjabi", language: "Punjabi", bpm: 124 }
  ], null, { brief: p });
  assert.equal(pick.track.id, "2");
  assert.match(pick.reasoning, /your brief/);
});
