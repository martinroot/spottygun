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
