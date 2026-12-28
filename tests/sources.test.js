import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHearThisTrack, normalizeHearThisKey, archiveQuery, normalizeArchiveFiles } from '../src/sources.js';

test('hearthis normalization: bpm, key, language, source badge', () => {
  const t = normalizeHearThisTrack({ id:'14816340', title:'Kya Muje Pyar He X Wont Stop Rocking', genre:'Bollywood', bpm:'129', key:'Abm', duration:'170', stream_url:'https://hearthis.app/x/listen/?s=2', playback_count:'574', user:{username:'Dj_Dhruv'} }, 'bollywood');
  assert.equal(t.source, 'HearThis'); assert.equal(t.bpm, 129); assert.equal(t.key, 'G♯ minor');
  assert.equal(t.language, 'Hindi'); assert.equal(t.duration, 170);
  assert.equal(normalizeHearThisKey('F#m'), 'F♯ minor'); assert.equal(normalizeHearThisKey('C'), 'C major');
  assert.equal(normalizeHearThisTrack({ id:'1', private:'1', stream_url:'x' }), null);
  assert.equal(normalizeHearThisTrack({ id:'1', bpm:'0', duration:'100', stream_url:'x', title:'x' }).bpm, null);
});

test('archive query targets music collections, excludes spoken junk', () => {
  const q = archiveQuery('bollywood remix');
  assert.match(q, /opensource_audio/); assert.match(q, /title:\(bollywood\)/); assert.match(q, /NOT collection/);
});

test('archive files filtered to DJ-usable durations, BPM unknown', () => {
  const item = { identifier:'old-hindi-songs', title:'Old Hindi Songs', creator:'Various', downloads:5000 };
  const files = [
    { name:'Song One.mp3', length:'214.5' }, { name:'Jukebox.m4a', length:'7831' },
    { name:'notes.txt', length:'10' }, { name:'Short.mp3', length:'30' }];
  const tracks = normalizeArchiveFiles(item, files, 'bollywood');
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].source, 'Archive'); assert.equal(tracks[0].bpm, null);
  assert.equal(tracks[0].url, 'https://archive.org/download/old-hindi-songs/Song%20One.mp3');
  assert.deepEqual(normalizeArchiveFiles({ identifier:'x', title:'Quran Hindi Translation' }, files), []);
});
