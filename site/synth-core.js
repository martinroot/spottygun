(function (root) {
  'use strict';
  const SAMPLE_RATE = 24000;

  function wav(samples) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const stamp = (offset, value) => {
      for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
    };
    stamp(0, 'RIFF'); view.setUint32(4, buffer.byteLength - 8, true);
    stamp(8, 'WAVE'); stamp(12, 'fmt '); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 2, true);
    view.setUint32(24, SAMPLE_RATE, true); view.setUint32(28, SAMPLE_RATE * 4, true);
    view.setUint16(32, 4, true); view.setUint16(34, 16, true);
    stamp(36, 'data'); view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
    return buffer;
  }

  function randomSource(seed) {
    let n = seed >>> 0;
    return () => {
      n += 0x6D2B79F5;
      let t = Math.imul(n ^ (n >>> 15), n | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const TAU = Math.PI * 2;

  function frequency(note) { return 440 * Math.pow(2, (note - 69) / 12); }

  function createVoices({frames, drive = 1, piano = false, rnd = randomSource(1)}) {
    const left = new Float32Array(frames), right = new Float32Array(frames);
    const add = (start, length, pan, sound) => {
      const first = Math.max(0, Math.round(start * SAMPLE_RATE));
      const end = Math.min(frames, first + Math.floor(length * SAMPLE_RATE));
      const leftGain = Math.sqrt((1 - pan) / 2);
      const rightGain = Math.sqrt((1 + pan) / 2);
      for (let i = first; i < end; i++) {
        const value = sound((i - first) / SAMPLE_RATE);
        left[i] += value * leftGain;
        right[i] += value * rightGain;
      }
    };
    const tone = (start, duration, note, amp, pan, kind) => {
      const hz = frequency(note) * TAU;
      add(start, duration, pan, t => {
        const phase = hz * t;
        const release = Math.min(1, (duration - t) / (kind === 'pad' ? .45 : .09));
        const attack = Math.min(1, t / (kind === 'pad' ? .26 : .016));
        const envelope = attack * release;
        if (kind === 'pad') return amp * envelope * (.57 * Math.sin(phase) + .19 * Math.sin(phase * 2.004) + .18 * Math.sin(phase * .997));
        if (kind === 'bass') return amp * envelope * Math.exp(-t * 2) * (.75 * Math.sin(phase) + .22 * Math.sin(phase * 2));
        const harmonic = piano ? .31 * Math.sin(phase * 2.001) + .13 * Math.sin(phase * 3.006) : .22 * Math.sin(phase * 2 + Math.sin(t * 12) * .24);
        return amp * envelope * Math.exp(-t * (piano ? 4.8 : 2.7)) * (.68 * Math.sin(phase) + harmonic);
      });
    };
    const kick = (time, amp = 1) => add(time, .29, 0, t =>
      drive * .47 * amp * Math.sin(TAU * (44 * t + 3.3 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 15) * Math.min(1, t * 520));
    const snare = (time, amp = 1) => add(time, .15, .07, t =>
      drive * amp * (.18 * (rnd() * 2 - 1) + .045 * Math.sin(TAU * 176 * t)) * Math.exp(-t * 26));
    const hat = (time, amp = 1, pan = .42) => {
      let last = 0;
      add(time, .065, pan, t => {
        const noise = rnd() * 2 - 1;
        const sample = (noise - last) * drive * .065 * amp * Math.exp(-t * 53);
        last = noise;
        return sample;
      });
    };
    const finish = () => {
      const samples = new Int16Array(frames * 2);
      for (let i = 0; i < frames; i++) {
        const fade = Math.min(1, i / (SAMPLE_RATE * .035), (frames - 1 - i) / (SAMPLE_RATE * .45));
        samples[i * 2] = 30000 * Math.tanh(left[i] * 1.35) * fade;
        samples[i * 2 + 1] = 30000 * Math.tanh(right[i] * 1.35) * fade;
      }
      return wav(samples);
    };
    return {add, tone, kick, snare, hat, finish};
  }

  const api = {SAMPLE_RATE, TAU, randomSource, frequency, wav, createVoices};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SynthCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
