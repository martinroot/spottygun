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

  function durationOf(comp) {
    return clamp(comp?.bars, 1, 8, 1) * 4 * 60 / clamp(comp?.bpm, 55, 190, 108);
  }

  const api = {LANES, defaultComposition, durationOf};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Composition = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
