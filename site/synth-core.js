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

  const api = {SAMPLE_RATE, wav};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SynthCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
