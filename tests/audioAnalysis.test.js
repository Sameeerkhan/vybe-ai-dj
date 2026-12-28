import test from 'node:test';
import assert from 'node:assert/strict';
import { analyseBuffer, tempoRatio } from '../src/audioAnalysis.js';

test('tempoRatio stays within conservative pitch-shift limits', () => {
  assert.equal(tempoRatio(120, 120), 1);
  assert.ok(tempoRatio(140, 100) <= 1.06);
  assert.ok(tempoRatio(80, 150) >= 0.94);
  assert.equal(tempoRatio(null, 120), 1);
});

test('analyseBuffer returns explicit confidence metadata', () => {
  const sampleRate = 8000;
  const length = sampleRate * 4;
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) samples[i] = 0.15 * Math.sin(2 * Math.PI * 220 * i / sampleRate);
  const fakeBuffer = { sampleRate, length, numberOfChannels: 1, getChannelData: () => samples };
  const result = analyseBuffer(fakeBuffer);
  assert.ok(Object.hasOwn(result, 'bpm'));
  assert.ok(Object.hasOwn(result, 'bpmConfidence'));
  assert.ok(Object.hasOwn(result, 'key'));
  assert.ok(Object.hasOwn(result, 'keyConfidence'));
  assert.ok(result.bpmConfidence >= 0 && result.bpmConfidence <= 1);
  assert.ok(result.keyConfidence >= 0 && result.keyConfidence <= 1);
});

import { sequenceTracks } from '../src/setSequencer.js';

test('sequenceTracks keeps every selected track exactly once', () => {
  const tracks = [
    { id: 'a', bpm: 100, key: 'C major', keyConfidence: .8, genre: 'House', language: 'English' },
    { id: 'b', bpm: 102, key: 'G major', keyConfidence: .8, genre: 'House', language: 'English' },
    { id: 'c', bpm: 128, key: 'A minor', keyConfidence: .8, genre: 'EDM', language: 'English' },
    { id: 'd', bpm: 110, key: 'A minor', keyConfidence: .8, genre: 'EDM', language: 'Hindi' }
  ];
  const result = sequenceTracks(tracks, 'Party');
  assert.equal(result.length, tracks.length);
  assert.deepEqual(new Set(result.map(t => t.id)), new Set(tracks.map(t => t.id)));
});
