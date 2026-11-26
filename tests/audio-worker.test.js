const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../site/audio-worker.js');
const C = require('../site/composition.js');
const magic = buf => String.fromCharCode(...new Uint8Array(buf, 0, 4));

test('renderComposition returns a WAV ArrayBuffer', () => {
  const buf = W.renderComposition(C.defaultComposition());
  assert.ok(buf instanceof ArrayBuffer);
  assert.equal(magic(buf), 'RIFF');
});

test('renderComposition is deterministic for the same seed', () => {
  const a = C.defaultComposition();
  assert.deepEqual(new Uint8Array(W.renderComposition(a)), new Uint8Array(W.renderComposition(a)));
});

test('different seeds produce different audio bytes', () => {
  const a = C.defaultComposition();
  const b = {...a, seed: a.seed + 1};
  assert.notDeepEqual(new Uint8Array(W.renderComposition(a)), new Uint8Array(W.renderComposition(b)));
});

test('legacy render(track) still returns a WAV', () => {
  const buf = W.render({genre: 'Synthwave', prompt: 'neon drive', mood: 'Dreamy',
    seed: 617, bpm: 108, duration: 1});
  assert.equal(magic(buf), 'RIFF');
});
