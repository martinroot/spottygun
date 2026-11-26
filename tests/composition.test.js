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
