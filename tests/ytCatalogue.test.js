import { test } from "node:test";
import assert from "node:assert/strict";
import { YT_CATALOGUE, YT_OCCASIONS, detectYtOccasion, pickYtSet,
  orderByArc, arcTargetEnergy, catalogueStats } from "../src/ytCatalogue.js";

test("catalogue integrity: every occasion 10+ songs, valid unique IDs, energy 1-5", () => {
  const stats = catalogueStats();
  for (const occ of YT_OCCASIONS) {
    const songs = YT_CATALOGUE[occ.id] || [];
    assert.ok(songs.length >= 10, `${occ.id} has ${songs.length} songs (stats ${stats[occ.id]})`);
    const ids = songs.map(s => s.id);
    assert.equal(new Set(ids).size, ids.length, `${occ.id} duplicate IDs`);
    for (const s of songs) {
      assert.match(s.id, /^[A-Za-z0-9_-]{11}$/, `${occ.id} bad id ${s.id}`);
      assert.ok(s.title && s.title.length > 2, `${occ.id} missing title`);
      assert.ok(s.energy >= 1 && s.energy <= 5, `${occ.id} energy out of range`);
    }
  }
});

test("occasion mapping incl. Hinglish", () => {
  assert.equal(detectYtOccasion("haldi music ke song chalane hain").occasion.id, "haldi");
  assert.equal(detectYtOccasion("haldi ke gaane chalao").occasion.id, "haldi");
  assert.equal(detectYtOccasion("mehndi wale gaane lagao").occasion.id, "mehendi");
  assert.equal(detectYtOccasion("sangeet night family dance").occasion.id, "sangeet");
  assert.equal(detectYtOccasion("baraat mein dhol baja").occasion.id, "baraat");
  assert.equal(detectYtOccasion("slow romantic songs").occasion.id, "romantic");
  assert.equal(detectYtOccasion("sirf Punjabi chalao").occasion.id, "punjabi");
  assert.equal(detectYtOccasion("90s ke gaane").occasion.id, "retro90s");
  assert.equal(detectYtOccasion("gym workout full power").occasion.id, "gym");
  assert.equal(detectYtOccasion("birthday party").occasion.id, "birthday");
  assert.equal(detectYtOccasion("sufi night qawwali").occasion.id, "sufi");
  assert.equal(detectYtOccasion("long drive road trip").occasion.id, "roadtrip");
  assert.equal(detectYtOccasion("shaadi ke gaane").occasion.id, "wedding");
});

test("unknown brief falls back honestly to party, matched=false", () => {
  const d = detectYtOccasion("kuch bhi acha sa");
  assert.equal(d.matched, false);
  const pick = pickYtSet("kuch bhi acha sa");
  assert.equal(pick.matched, false);
  assert.match(pick.note, /closest set/i);
  assert.ok(pick.tracks.length >= 10);
});

test("AI pick: haldi set arc-ordered soft to peak, thumbnails, dedupe", () => {
  const pick = pickYtSet("haldi music ke song chalane hain", { seed: 3 });
  assert.equal(pick.occasion.id, "haldi");
  assert.equal(pick.matched, true);
  assert.ok(pick.tracks.length >= 10);
  assert.equal(new Set(pick.tracks.map(t => t.videoId)).size, pick.tracks.length);
  for (const t of pick.tracks) assert.match(t.thumbnail, /i\.ytimg\.com\/vi\//);
  const firstHalf = pick.tracks.slice(0, 4).reduce((a, t) => a + t.energy, 0) / 4;
  const lastHalf = pick.tracks.slice(-4).reduce((a, t) => a + t.energy, 0) / 4;
  assert.ok(lastHalf >= firstHalf, `arc should rise: ${firstHalf} -> ${lastHalf}`);
  assert.ok(pick.chips[0] === "Haldi");
});

test("shuffle re-pick: different seed changes order, same seed reproduces", () => {
  const a = pickYtSet("sangeet", { seed: 1 }).tracks.map(t => t.videoId).join(",");
  const a2 = pickYtSet("sangeet", { seed: 1 }).tracks.map(t => t.videoId).join(",");
  const b = pickYtSet("sangeet", { seed: 7 }).tracks.map(t => t.videoId).join(",");
  assert.equal(a, a2);
  assert.notEqual(a, b);
});

test("arc targets: soft-peak rises, flat-soft stays low, peak stays high", () => {
  assert.ok(arcTargetEnergy("soft-peak", 0) < arcTargetEnergy("soft-peak", 1));
  assert.ok(arcTargetEnergy("flat-soft", 0.5) <= 2.2);
  assert.ok(arcTargetEnergy("peak", 0) >= 4.4);
  const songs = [1, 2, 3, 4, 5].map(e => ({ id: `id${e}`, energy: e }));
  const ordered = orderByArc(songs, "soft-peak", 1);
  assert.ok(ordered[ordered.length - 1].energy >= ordered[0].energy);
});

test("romantic pick stays soft", () => {
  const pick = pickYtSet("slow romantic date night", { seed: 2 });
  assert.equal(pick.occasion.id, "romantic");
  const avg = pick.tracks.reduce((a, t) => a + t.energy, 0) / pick.tracks.length;
  assert.ok(avg <= 2.6, `romantic avg energy ${avg}`);
});
