const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../site/synth-core.js');

test('wav writes RIFF/WAVE header for stereo 24 kHz PCM', () => {
  const buf = S.wav(new Int16Array([0, 1, -1, 2]));
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...bytes.slice(8, 12)), 'WAVE');
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 24000);
  assert.equal(buf.byteLength, 44 + 4 * 2);
});

test('randomSource is deterministic for the same seed', () => {
  const a = S.randomSource(617), b = S.randomSource(617);
  assert.deepEqual(Array.from({length: 4}, () => a()), Array.from({length: 4}, () => b()));
});

test('createVoices finish returns a non-empty WAV buffer', () => {
  const v = S.createVoices({frames: 240, drive: .8, rnd: S.randomSource(1)});
  v.kick(0);
  v.tone(0, .1, 60, .2, 0, 'lead');
  const buf = v.finish();
  assert.equal(String.fromCharCode(...new Uint8Array(buf, 0, 4)), 'RIFF');
  assert.ok(buf.byteLength > 44);
});
