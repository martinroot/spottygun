(function (root) {
  'use strict';
  const LANES = ['drums', 'bass', 'chords', 'lead'];
  const Core = (typeof module !== 'undefined' && module.exports) ? require('./synth-core.js') : root.SynthCore;
  const makeRng = seed => Core.randomSource(seed >>> 0);
  const pattern = rnd => Array.from({length: 16}, (_, i) => rnd() > (i % 4 === 0 ? .35 : .78) ? 1 : 0);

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

  function randomize(comp, seed, rnd = makeRng(seed)) {
    const lanes = {};
    for (const lane of LANES) lanes[lane] = pattern(rnd);
    return {...comp, seed: seed >>> 0, lanes};
  }

  function toggleStep(comp, lane, index) {
    if (!LANES.includes(lane)) throw new Error('Unknown lane: ' + lane);
    if (!Number.isInteger(index) || index < 0 || index > 15) throw new Error('Step index out of range: ' + index);
    const lanes = {...comp.lanes, [lane]: comp.lanes[lane].map((v, i) => i === index ? (v ? 0 : 1) : v)};
    return {...comp, lanes};
  }

  function setLane(comp, lane, values) {
    if (!LANES.includes(lane)) throw new Error('Unknown lane: ' + lane);
    if (!Array.isArray(values) || values.length !== 16) throw new Error('Lane must contain 16 steps');
    return {...comp, lanes: {...comp.lanes, [lane]: values.map(v => v ? 1 : 0)}};
  }

  function validateComposition(comp) {
    const src = comp && typeof comp === 'object' ? comp : {};
    const lanes = {};
    for (const lane of LANES) {
      const raw = Array.isArray(src.lanes?.[lane]) ? src.lanes[lane] : [];
      lanes[lane] = Array.from({length: 16}, (_, i) => raw[i] ? 1 : 0);
    }
    return {
      title: typeof src.title === 'string' ? src.title.slice(0, 80) : 'Untitled composition',
      genre: typeof src.genre === 'string' ? src.genre.slice(0, 40) : 'Synthwave',
      bpm: clamp(src.bpm, 55, 190, 108),
      bars: clamp(src.bars, 1, 8, 1),
      seed: clamp(src.seed, 0, 4294967295, 1) >>> 0,
      lanes
    };
  }

  function durationOf(comp) {
    return clamp(comp?.bars, 1, 8, 1) * 4 * 60 / clamp(comp?.bpm, 55, 190, 108);
  }

  const api = {LANES, defaultComposition, randomize, toggleStep, setLane, validateComposition, durationOf, makeRng};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Composition = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
