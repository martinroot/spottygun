if (typeof importScripts === 'function') importScripts('synth-core.js', 'composition.js');
const Core = (typeof self !== 'undefined' && self.SynthCore) ? self.SynthCore : require('./synth-core.js');
const Composition = (typeof self !== 'undefined' && self.Composition) ? self.Composition : require('./composition.js');
const {SAMPLE_RATE, TAU, randomSource, createVoices} = Core;

const PROFILES = {
  Synthwave: { bpm: 108, bass: .9, chord: .77, lead: .85, drive: .79, root: 45 },
  Ambient: { bpm: 72, bass: .43, chord: 1.22, lead: .43, drive: .12, root: 48 },
  Techno: { bpm: 132, bass: 1.15, chord: .47, lead: .71, drive: 1.18, root: 42 },
  'Lo-fi': { bpm: 84, bass: .81, chord: .98, lead: .55, drive: .65, root: 46 },
  Cinematic: { bpm: 96, bass: .62, chord: 1.13, lead: .9, drive: .45, root: 43 },
  House: { bpm: 124, bass: 1, chord: .82, lead: .71, drive: 1, root: 44 },
  'Drum & Bass': { bpm: 172, bass: 1.2, chord: .57, lead: .8, drive: 1.25, root: 41 }
};

function render(track) {
  const profile = PROFILES[track.genre] || PROFILES.Synthwave;
  const prompt = (track.prompt || '').toLowerCase();
  const mellow = /soft|chill|calm|gentle|relax|slow|dream|no drums/.test(prompt);
  const hard = /hard|heavy|driv|fast|club|punch|aggress|energetic/.test(prompt);
  const piano = /piano|keys|rhodes|bell/.test(prompt) || track.genre === 'Lo-fi';
  const noDrums = /no drums|beatless|drumless/.test(prompt);
  const bright = /uplift|happy|bright|euphor|sunny|warm/.test(prompt) || track.mood === 'Uplifting';
  const dark = /dark|dystop|shadow|night|tense/.test(prompt) || track.mood === 'Dark';
  const ambient = track.genre === 'Ambient';
  const rnd = randomSource(track.seed >>> 0);
  const beat = 60 / track.bpm;
  const frames = Math.max(1, Math.floor(SAMPLE_RATE * track.duration));
  const chordShapes = bright ? [[0,4,7,11],[5,9,12,16],[9,12,16,19],[7,11,14,17]]
    : [[0,3,7,10],[8,12,15,19],[3,7,10,14],[10,14,17,21]];
  const root = profile.root + Math.floor(rnd() * 5) + (dark ? -2 : 0);
  const drive = profile.drive * (mellow ? .68 : hard ? 1.12 : 1);
  const v = createVoices({frames, drive, piano, rnd});
  const {tone, kick, snare, hat} = v;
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
      const fourFloor = ['House', 'Techno', 'Synthwave'].includes(track.genre);
      const isKick = step === 0 || (fourFloor ? step % 2 === 0 : step === 5 || (step === 4 && bar % 2 === 0));
      if (isKick) kick(time);
      if (step === 2 || step === 6) snare(time);
      if (step % 2 || hard) hat(time, 1, step % 4 === 1 ? -.49 : .42);
    }
  }
  return v.finish();
}

function renderComposition(raw) {
  const comp = Composition.validateComposition(raw);
  const profile = PROFILES[comp.genre] || PROFILES.Synthwave;
  const rnd = randomSource(comp.seed);
  const beat = 60 / comp.bpm;
  const stepLen = beat / 4;
  const frames = Math.floor(SAMPLE_RATE * comp.bars * 4 * beat);
  const v = createVoices({frames, drive: profile.drive, piano: comp.genre === 'Lo-fi', rnd});
  const {tone, kick, snare, hat} = v;
  const bright = ['House', 'Lo-fi'].includes(comp.genre);
  const dark = ['Techno', 'Cinematic'].includes(comp.genre);
  const chordShapes = bright ? [[0,4,7,11],[5,9,12,16],[9,12,16,19],[7,11,14,17]]
    : [[0,3,7,10],[8,12,15,19],[3,7,10,14],[10,14,17,21]];
  const scale = bright ? [0,2,4,7,9,11,12] : [0,2,3,5,7,10,12];
  const root = profile.root + (comp.seed % 5) + (dark ? -2 : 0);
  for (let bar = 0; bar < comp.bars; bar++) {
    const chord = chordShapes[(bar + comp.seed) % chordShapes.length];
    for (let step = 0; step < 16; step++) {
      const t = (bar * 16 + step) * stepLen;
      const L = comp.lanes;
      if (L.drums[step]) {
        if (step % 4 === 0) kick(t);
        if (step === 4 || step === 12) snare(t);
        if (step % 2 === 1) hat(t, .7, step % 4 === 1 ? -.49 : .42);
      }
      if (L.bass[step]) {
        const note = root - 12 + (step === 14 ? 7 : 0);
        tone(t, stepLen * 1.7, note, profile.bass * .175, 0, 'bass');
      }
      if (L.chords[step] && step % 4 === 0) {
        for (let i = 0; i < chord.length; i++) {
          tone(t + i * .022, beat * 3.6, root + 12 + chord[i], profile.chord * .05, (i - 1.5) * .39, 'pad');
        }
      }
      if (L.lead[step]) {
        const note = root + 24 + scale[(step + bar * 2) % scale.length];
        tone(t, stepLen * 1.4, note, profile.lead * .145, step % 2 ? .38 : -.30, 'lead');
      }
    }
  }
  return v.finish();
}

if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = ({data}) => {
    try {
      const buffer = data.kind === 'composition' ? renderComposition(data.composition) : render(data.track);
      self.postMessage({id: data.id, buffer}, [buffer]);
    } catch (error) {
      self.postMessage({id: data.id, error: error.message});
    }
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = {render, renderComposition};
