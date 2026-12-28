import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQueries, normalizeTrack, normalizeKey, fitScore } from '../src/audius.js';

test('buildQueries maps DJ, genre, language and mood to searches', () => {
  const q = buildQueries({ djId:'desi', genres:['Bollywood','Punjabi'], langs:['Hindi'], mood:'High energy', mode:'Party', brief:'punjabi bangers' });
  assert.ok(q.some(x=>x.includes('bollywood')));
  assert.ok(q.some(x=>x.includes('punjabi')));
  assert.ok(q.length<=10); assert.ok(q.length>6);
});

test('normalizeTrack builds stream URL and metadata', () => {
  const t = normalizeTrack({ id:'ANM13', title:'Bombay Mashup', genre:'Electronic', mood:'Sentimental', bpm:120.4, musical_key:'G flat minor', duration:150, play_count:6208, is_streamable:true, user:{name:'PARTYPREET'}, artwork:{'480x480':'https://x/y.jpg'} }, 'bollywood');
  assert.equal(t.url, 'https://discoveryprovider.audius.co/v1/tracks/ANM13/stream?app_name=VYBE');
  assert.equal(t.bpm, 120);
  assert.equal(t.key, 'F♯ minor');
  assert.equal(t.language, 'Hindi');
  assert.equal(normalizeTrack({ id:'x', is_streamable:false }), null);
});

test('normalizeKey and fitScore behave', () => {
  assert.equal(normalizeKey('B flat major'), 'A♯ major');
  assert.equal(normalizeKey(null), null);
  const good = fitScore({ title:'Bollywood Party Remix', genre:'Electronic', sourceQuery:'bollywood remix', language:'Hindi', mood:null, bpm:124, duration:210, playCount:5000 }, { genres:['Bollywood'], langs:['Hindi'] });
  const bad = fitScore({ title:'Long Mix', genre:'Ambient', sourceQuery:'x', language:'English', mood:null, bpm:null, duration:3600, playCount:1 }, { genres:['Bollywood'], langs:['Hindi'] });
  assert.ok(good > bad);
});
