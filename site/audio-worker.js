const SAMPLE_RATE = 24000;
const TAU = Math.PI * 2;
const PROFILES = {
  Synthwave: { bpm: 108, bass: .9, chord: .77, lead: .85, drive: .79, root: 45 },
  Ambient: { bpm: 72, bass: .43, chord: 1.22, lead: .43, drive: .12, root: 48 },
  Techno: { bpm: 132, bass: 1.15, chord: .47, lead: .71, drive: 1.18, root: 42 },
  'Lo-fi': { bpm: 84, bass: .81, chord: .98, lead: .55, drive: .65, root: 46 },
  Cinematic: { bpm: 96, bass: .62, chord: 1.13, lead: .9, drive: .45, root: 43 },
  House: { bpm: 124, bass: 1, chord: .82, lead: .71, drive: 1, root: 44 },
  'Drum & Bass': { bpm: 172, bass: 1.2, chord: .57, lead: .8, drive: 1.25, root: 41 }
};
function randomSource(seed) {
  let n = seed >>> 0;
  return () => {
    n += 0x6D2B79F5;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function frequency(note) { return 440 * Math.pow(2, (note - 69) / 12); }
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
function render(track) {
  const profile = PROFILES[track.genre] || PROFILES.Synthwave;
  const prompt = track.prompt.toLowerCase();
  const mellow = /soft|chill|calm|gentle|relax|slow|dream|no drums/.test(prompt);
  const hard = /hard|heavy|driv|fast|club|punch|aggress|energetic/.test(prompt);
  const piano = /piano|keys|rhodes|bell/.test(prompt) || track.genre === 'Lo-fi';
  const noDrums = /no drums|beatless|drumless/.test(prompt);
  const bright = /uplift|happy|bright|euphor|sunny|warm/.test(prompt) || track.mood === 'Uplifting';
  const dark = /dark|dystop|shadow|night|tense/.test(prompt) || track.mood === 'Dark';
  const ambient = track.genre === 'Ambient';
  const rnd = randomSource(track.seed);
  const beat = 60 / track.bpm;
  const frames = SAMPLE_RATE * track.duration;
  const left = new Float32Array(frames), right = new Float32Array(frames);
  const chordShapes = bright ? [[0,4,7,11],[5,9,12,16],[9,12,16,19],[7,11,14,17]] : [[0,3,7,10],[8,12,15,19],[3,7,10,14],[10,14,17,21]];
  const root = profile.root + Math.floor(rnd() * 5) + (dark ? -2 : 0);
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
  const drive = profile.drive * (mellow ? .68 : hard ? 1.12 : 1);
  const motif = Array.from({length: 8}, () => Math.floor(rnd() * 7));
  const scale = bright ? [0,2,4,7,9,11,12] : [0,2,3,5,7,10,12];
  for (let bar = 0; bar * 4 * beat < track.duration; bar++) {
    const start = bar * beat * 4;
    const chord = chordShapes[(bar + track.seed % 3) % chordShapes.length];
    for (let i = 0; i < chord.length; i++) {
      tone(start + i * .022, beat * 4 + .34, root + chord[i] + 12, profile.chord * .049, (i - 1.5) * .39, 'pad');
    }
    for (let step = 0; step < 8; step++) {
      const swing = track.genre === 'Lo-fi' && step % 2 ? beat * .1 : 0;
      const time = start + beat * step / 2 + swing;
      if (step % 2 === 0 || (!ambient && rnd() > .57)) {
        const octave = step === 7 && rnd() > .55 ? 12 : 0;
        tone(time, beat * (ambient ? 1.45 : .65), root + chord[0] - 12 + octave, profile.bass * .175, 0, 'bass');
      }
      if (step % (ambient ? 3 : 2) === 0 || rnd() > .73) {
        const interval = scale[motif[(step + (bar % 4 === 3 ? 2 : 0)) % 8]];
        const note = root + 24 + chord[0] + interval;
        const pan = step % 2 ? .38 : -.30;
        tone(time, beat * (ambient ? 1.5 : .85), note, profile.lead * .145, pan, 'lead');
        tone(time + beat * .72, beat * .85, note, profile.lead * .032, -pan, 'lead');
      }
      if (noDrums) continue;
      const fourFloor = ['House','Techno','Synthwave'].includes(track.genre);
      const kick = step === 0 || (fourFloor ? step % 2 === 0 : step === 5 || (step === 4 && bar % 2 === 0));
      if (kick) add(time, .29, 0, t => drive * .47 * Math.sin(TAU * (44 * t + 3.3 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 15) * Math.min(1,t * 520));
      if (step === 2 || step === 6) add(time, .15, .07, t => drive * (.18 * (rnd() * 2 - 1) + .045 * Math.sin(TAU * 176 * t)) * Math.exp(-t * 26));
      if (step % 2 || hard) {
        let last = 0;
        add(time, .065, step % 4 === 1 ? -.49 : .42, t => {
          const noise = rnd() * 2 - 1;
          const sample = (noise - last) * drive * .065 * Math.exp(-t * 53);
          last = noise;
          return sample;
        });
      }
    }
  }
  const samples = new Int16Array(frames * 2);
  for (let i = 0; i < frames; i++) {
    const fade = Math.min(1, i / (SAMPLE_RATE * .035), (frames - 1 - i) / (SAMPLE_RATE * .45));
    samples[i * 2] = 30000 * Math.tanh(left[i] * 1.35) * fade;
    samples[i * 2 + 1] = 30000 * Math.tanh(right[i] * 1.35) * fade;
  }
  return wav(samples);
}
self.onmessage = ({data}) => {
  try {
    const buffer = render(data.track);
    self.postMessage({id:data.id, buffer}, [buffer]);
  } catch (error) {
    self.postMessage({id:data.id, error:error.message});
  }
};
