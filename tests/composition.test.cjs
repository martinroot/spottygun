const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../site/composition.js');

test('default composition has four 16-step lanes', () => {
  const comp = C.defaultComposition();
  assert.deepEqual(C.LANES, ['drums', 'bass', 'chords', 'lead']);
  for (const lane of C.LANES) {
    assert.equal(comp.lanes[lane].length, 16);
    assert.ok(comp.lanes[lane].every(v => v === 0 || v === 1));
  }
  assert.equal(C.durationOf(comp), 2 * 4 * 60 / 108);
});

test('toggleStep flips exactly one step without mutating input', () => {
  const a = C.defaultComposition();
  const before = a.lanes.lead.slice();
  const b = C.toggleStep(a, 'lead', 0);
  assert.equal(b.lanes.lead[0], before[0] ? 0 : 1);
  assert.deepEqual(a.lanes.lead, before);
  assert.deepEqual(b.lanes.drums, a.lanes.drums);
});

test('toggleStep rejects invalid lane and index', () => {
  const a = C.defaultComposition();
  assert.throws(() => C.toggleStep(a, 'guitar', 0), /Unknown lane/);
  assert.throws(() => C.toggleStep(a, 'lead', 16), /Step index/);
});

test('randomize is deterministic for a fixed rng', () => {
  const a = C.defaultComposition();
  const b = C.randomize(a, 123, C.makeRng(123));
  const c = C.randomize(a, 123, C.makeRng(123));
  assert.deepEqual(b, c);
  for (const lane of C.LANES) assert.equal(b.lanes[lane].length, 16);
});

test('setLane replaces one lane with 16 binary steps', () => {
  const a = C.defaultComposition();
  const b = C.setLane(a, 'drums', Array(16).fill(1));
  assert.deepEqual(b.lanes.drums, Array(16).fill(1));
  assert.deepEqual(b.lanes.bass, a.lanes.bass);
  assert.deepEqual(a.lanes.drums, C.defaultComposition().lanes.drums);
  assert.throws(() => C.setLane(a, 'lead', [1, 0]), /16 steps/);
});

test('validateComposition clamps bpm, bars, seed and pattern length', () => {
  const bad = {genre: 'Synthwave', bpm: 1000, bars: 99, seed: -1,
    lanes: {drums: [1, 1], bass: [], chords: [], lead: []}};
  const v = C.validateComposition(bad);
  assert.equal(v.bpm, 190);
  assert.equal(v.bars, 8);
  assert.equal(v.seed, 0);
  for (const lane of C.LANES) assert.equal(v.lanes[lane].length, 16);
});
