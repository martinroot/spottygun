(function (root) {
  'use strict';
  const LANES = ['drums', 'bass', 'chords', 'lead'];
  const clamp = (value, min, max, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : fallback;
  };

  function defaultComposition() {
    return {
      title: 'Untitled composition', genre: 'Synthwave', bpm: 108, bars: 2, seed: 617,
      lanes: {
        drums:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
        bass:   [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,1,0],
        chords: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
        lead:   [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0]
      }
    };
  }

  function toggleStep(comp, lane, index) {
    if (!LANES.includes(lane)) throw new Error('Unknown lane: ' + lane);
    if (!Number.isInteger(index) || index < 0 || index > 15) throw new Error('Step index out of range: ' + index);
    const lanes = {...comp.lanes, [lane]: comp.lanes[lane].map((v, i) => i === index ? (v ? 0 : 1) : v)};
    return {...comp, lanes};
  }

  function durationOf(comp) {
    return clamp(comp?.bars, 1, 8, 1) * 4 * 60 / clamp(comp?.bpm, 55, 190, 108);
  }

  const api = {LANES, defaultComposition, toggleStep, durationOf};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Composition = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
