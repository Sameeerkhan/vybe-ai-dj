import { test } from "node:test";
import assert from "node:assert/strict";
import { insertNext, appendToQueue, isInSet, pickReasoning } from "../src/queueOps.js";

test("insertNext puts the pick at the front, right after current", () => {
  assert.deepEqual(insertNext(["a", "b", "c"], "fav"), ["fav", "a", "b", "c"]);
  assert.deepEqual(insertNext([], "fav"), ["fav"]);
});

test("insertNext moves an already-queued track instead of duplicating", () => {
  assert.deepEqual(insertNext(["a", "fav", "b"], "fav"), ["fav", "a", "b"]);
});

test("appendToQueue appends and dedupes", () => {
  assert.deepEqual(appendToQueue(["a"], "fav"), ["a", "fav"]);
  assert.deepEqual(appendToQueue(["a", "fav"], "fav"), ["a", "fav"]);
});

test("isInSet covers current track and queue", () => {
  assert.equal(isInSet(["a"], "cur", "cur"), true);
  assert.equal(isInSet(["a"], "cur", "a"), true);
  assert.equal(isInSet(["a"], "cur", "fav"), false);
});

test("pickReasoning mentions BPM match", () => {
  const line = pickReasoning("play-next", { title: "Fav", bpm: 126 }, { bpm: 124 });
  assert.match(line, /queued next/);
  assert.match(line, /124→126 BPM/);
  assert.match(pickReasoning("mix-now", { title: "Fav", bpm: 126 }, { bpm: 124 }), /mixing into your pick now/);
});
