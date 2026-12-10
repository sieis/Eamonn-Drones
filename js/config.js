// ─────────────────────────────────────────────────────────────
// config.js : every knob, default, layer type and preset lives here.
// To customise: edit these objects. The UI and audio engine read
// from them, so new params / layer types / presets appear on their own.
// ─────────────────────────────────────────────────────────────

export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const OCTAVES = [1, 2, 3, 4];

const pct = v => Math.round(v * 100) + '%';
const hz = v => (v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : Math.round(v) + ' Hz');
const sec = v => v.toFixed(1) + ' s';
const rate = v => (v < 0.1 ? (1 / v).toFixed(0) + ' s cycle' : v.toFixed(2) + ' Hz');

export const INTERVAL_NAMES = {
  '-24': 'Two octaves down', '-12': 'Octave down', '-5': 'Fourth down', 0: 'Root',
  2: 'Second', 3: 'Minor third', 4: 'Major third', 5: 'Fourth', 7: 'Fifth', 9: 'Sixth',
  10: 'Minor seventh', 11: 'Major seventh', 12: 'Octave', 14: 'Ninth', 15: 'Minor tenth',
  16: 'Tenth', 19: 'Twelfth', 24: 'Two octaves up',
};
const interval = v => INTERVAL_NAMES[v] ?? `${v > 0 ? '+' : ''}${v} semitones`;

// Overall output and room.
export const MASTER_PARAMS = [
  { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
  { key: 'space', label: 'Space', min: 0, max: 1, step: 0.01, fmt: pct },
  { key: 'warmth', label: 'Warmth', min: 300, max: 16000, step: 1, log: true, fmt: hz },
  { key: 'drift', label: 'Drift speed', min: 0.25, max: 4, step: 0.01, log: true, fmt: v => v.toFixed(2) + '×' },
];

// One drone voice = two detuned oscillators → filter → amp, with a slow LFO.
export const VOICE_PARAMS = [
  { key: 'interval', label: 'Pitch', min: -24, max: 24, step: 1, fmt: interval },
  { key: 'wave', label: 'Wave', type: 'choice', options: ['sine', 'triangle', 'sawtooth', 'square'], names: ['Sine', 'Tri', 'Saw', 'Square'] },
  { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
  { key: 'cutoff', label: 'Tone', min: 60, max: 8000, step: 1, log: true, fmt: hz },
  { more: true, key: 'resonance', label: 'Resonance', min: 0, max: 18, step: 0.1, fmt: v => v.toFixed(1) },
  { more: true, key: 'detune', label: 'Chorus', min: 0, max: 40, step: 0.5, fmt: v => v.toFixed(1) + ' ct' },
  { more: true, key: 'lfoRate', label: 'Movement speed', min: 0.01, max: 1, step: 0.001, log: true, fmt: rate },
  { key: 'lfoDepth', label: 'Movement depth', min: 0, max: 1, step: 0.01, fmt: pct },
  { more: true, key: 'pan', label: 'Pan', min: -1, max: 1, step: 0.01, fmt: v => (Math.abs(v) < 0.02 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100)) },
];

export const VOICE_DEFAULT = {
  on: true, interval: 0, wave: 'triangle', volume: 0.6, cutoff: 900, resonance: 1,
  detune: 8, lfoRate: 0.06, lfoDepth: 0.4, pan: 0,
};

// Loop layers. `engine` names the class in js/audio/layers.js.
// Add a new layer type by adding an entry here (and a class if the sound is new).
export const LAYER_TYPES = {
  wind: {
    label: 'Wind wash', engine: 'noise', blurb: 'Filtered noise that swells and recedes.',
    params: [
      { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
      { key: 'color', label: 'Colour', type: 'choice', options: ['brown', 'pink', 'white'], names: ['Brown', 'Pink', 'White'] },
      { key: 'tone', label: 'Tone', min: 100, max: 10000, step: 1, log: true, fmt: hz },
      { key: 'swell', label: 'Swell speed', min: 0.01, max: 0.5, step: 0.001, log: true, fmt: rate },
      { key: 'pan', label: 'Pan', min: -1, max: 1, step: 0.01, fmt: v => (Math.abs(v) < 0.02 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100)) },
    ],
    defaults: { volume: 0.4, color: 'brown', tone: 900, swell: 0.05, pan: 0 },
  },
  crackle: {
    label: 'Hearth crackle', engine: 'grain', blurb: 'Sparse pops and snaps, like a wood fire or vinyl.',
    grain: { length: 0.025, rate: [0.4, 2.2], loudPow: 3, filter: 'bandpass' },
    params: [
      { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
      { key: 'density', label: 'Density', min: 0.5, max: 40, step: 0.1, log: true, fmt: v => v.toFixed(1) + ' / s' },
      { key: 'tone', label: 'Tone', min: 300, max: 8000, step: 1, log: true, fmt: hz },
    ],
    defaults: { volume: 0.35, density: 5, tone: 1800 },
  },
  rain: {
    label: 'Soft rain', engine: 'grain', blurb: 'Dense tiny droplets on a window.',
    grain: { length: 0.012, rate: [1.2, 3.5], loudPow: 1.6, filter: 'highpass' },
    params: [
      { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
      { key: 'density', label: 'Density', min: 5, max: 300, step: 1, log: true, fmt: v => Math.round(v) + ' / s' },
      { key: 'tone', label: 'Tone', min: 500, max: 9000, step: 1, log: true, fmt: hz },
    ],
    defaults: { volume: 0.25, density: 80, tone: 2500 },
  },
  chimes: {
    label: 'Chimes', engine: 'chimes', blurb: 'Random bell notes picked from a scale on the root.',
    scale: [0, 2, 4, 7, 9, 12, 14, 16, 19], // major pentatonic; try [0,3,5,7,10] for minor
    params: [
      { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
      { key: 'density', label: 'Notes per minute', min: 1, max: 60, step: 1, fmt: v => Math.round(v) },
      { key: 'octave', label: 'Register', min: 0, max: 3, step: 1, fmt: v => ['Low', 'Middle', 'High', 'Very high'][v] },
      { key: 'decay', label: 'Ring', min: 0.5, max: 12, step: 0.1, fmt: sec },
      { key: 'wave', label: 'Wave', type: 'choice', options: ['sine', 'triangle'], names: ['Sine', 'Tri'] },
    ],
    defaults: { volume: 0.3, density: 8, octave: 2, decay: 5, wave: 'sine' },
  },
  swell: {
    label: 'Breath swell', engine: 'swell', blurb: 'A low tone on the root that breathes in and out.',
    params: [
      { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
      { key: 'rate', label: 'Breath speed', min: 0.01, max: 0.4, step: 0.001, log: true, fmt: rate },
      { key: 'octave', label: 'Octave', min: -2, max: 1, step: 1, fmt: v => (v > 0 ? '+' : '') + v },
      { key: 'beat', label: 'Shimmer', min: 0, max: 3, step: 0.01, fmt: v => v.toFixed(2) + ' Hz' },
    ],
    defaults: { volume: 0.4, rate: 0.08, octave: -1, beat: 0.4 },
  },
};

// Starting points. A preset is a full state object.
export const PRESETS = {
  Hearth: {
    rootNote: 9, octave: 2,
    master: { volume: 0.7, space: 0.45, warmth: 4200, drift: 1 },
    voices: [
      { interval: 0, wave: 'sawtooth', volume: 0.55, cutoff: 420, resonance: 2, detune: 10, lfoRate: 0.05, lfoDepth: 0.5, pan: -0.2 },
      { interval: 7, wave: 'triangle', volume: 0.45, cutoff: 1200, resonance: 1, detune: 6, lfoRate: 0.031, lfoDepth: 0.4, pan: 0.25 },
      { interval: 12, wave: 'sine', volume: 0.35, cutoff: 2000, resonance: 0.5, detune: 4, lfoRate: 0.09, lfoDepth: 0.6, pan: 0 },
    ],
    layers: [
      { type: 'crackle', volume: 0.3, density: 4, tone: 1600 },
      { type: 'wind', volume: 0.3, color: 'brown', tone: 700, swell: 0.04, pan: 0 },
    ],
    melody: { tempo: 60, pad: { on: true, sound: 'Warm', progression: 'Sad and warm (i iv)', volume: 0.35, bars: 4 }, lead: { on: true, sound: 'Keys', scale: 'Minor pentatonic', density: 0.2, volume: 0.3 } },
  },
  'Deep night': {
    rootNote: 2, octave: 2,
    master: { volume: 0.7, space: 0.65, warmth: 2200, drift: 0.6 },
    voices: [
      { interval: -12, wave: 'sine', volume: 0.6, cutoff: 300, resonance: 0, detune: 3, lfoRate: 0.02, lfoDepth: 0.3, pan: 0 },
      { interval: 0, wave: 'triangle', volume: 0.5, cutoff: 600, resonance: 3, detune: 12, lfoRate: 0.04, lfoDepth: 0.6, pan: -0.35 },
      { interval: 15, wave: 'sine', volume: 0.25, cutoff: 1500, resonance: 1, detune: 5, lfoRate: 0.07, lfoDepth: 0.7, pan: 0.4 },
    ],
    layers: [
      { type: 'swell', volume: 0.35, rate: 0.05, octave: -1, beat: 0.3 },
      { type: 'wind', volume: 0.2, color: 'pink', tone: 500, swell: 0.025, pan: 0.2 },
    ],
    melody: { tempo: 48, pad: { on: true, sound: 'Choir', progression: 'Night drive (i VI III VII)', volume: 0.35, bars: 4, brightness: 0.7, softness: 1.6 }, lead: { on: false } },
  },
  'Morning fog': {
    rootNote: 5, octave: 3,
    master: { volume: 0.65, space: 0.7, warmth: 9000, drift: 1.2 },
    voices: [
      { interval: 0, wave: 'triangle', volume: 0.5, cutoff: 1400, resonance: 1, detune: 9, lfoRate: 0.08, lfoDepth: 0.4, pan: -0.3 },
      { interval: 4, wave: 'sine', volume: 0.35, cutoff: 2400, resonance: 0.5, detune: 6, lfoRate: 0.05, lfoDepth: 0.5, pan: 0.3 },
      { interval: 7, wave: 'triangle', volume: 0.35, cutoff: 1800, resonance: 1, detune: 7, lfoRate: 0.11, lfoDepth: 0.4, pan: 0 },
      { interval: 14, wave: 'sine', volume: 0.2, cutoff: 3000, resonance: 0, detune: 3, lfoRate: 0.04, lfoDepth: 0.8, pan: 0.1 },
    ],
    layers: [
      { type: 'chimes', volume: 0.22, density: 6, octave: 2, decay: 7, wave: 'sine' },
      { type: 'wind', volume: 0.2, color: 'pink', tone: 2500, swell: 0.06, pan: -0.2 },
    ],
    melody: { tempo: 72, pad: { on: true, sound: 'Glass', progression: 'Dreamy (Imaj7 IVmaj7)', volume: 0.35, bars: 2 }, lead: { on: true, sound: 'Flute', scale: 'Lydian', density: 0.25, echo: 0.5 } },
  },
  'Rain room': {
    rootNote: 7, octave: 2,
    master: { volume: 0.7, space: 0.4, warmth: 6000, drift: 0.8 },
    voices: [
      { interval: 0, wave: 'sawtooth', volume: 0.45, cutoff: 500, resonance: 1.5, detune: 14, lfoRate: 0.03, lfoDepth: 0.5, pan: 0 },
      { interval: 10, wave: 'triangle', volume: 0.3, cutoff: 900, resonance: 1, detune: 8, lfoRate: 0.06, lfoDepth: 0.5, pan: 0.3 },
    ],
    layers: [
      { type: 'rain', volume: 0.3, density: 90, tone: 2800 },
      { type: 'wind', volume: 0.25, color: 'pink', tone: 1600, swell: 0.03, pan: 0 },
      { type: 'crackle', volume: 0.12, density: 1.5, tone: 1200 },
    ],
    melody: { tempo: 56, pad: { on: true, sound: 'Strings', progression: 'Home and away (I V vi IV)', volume: 0.3, bars: 4, brightness: 0.6 }, lead: { on: true, sound: 'Bell', scale: 'Chord tones', density: 0.15, wander: 3 } },
  },
};

export const DEFAULT_PRESET = 'Hearth';
export const STORAGE_KEY = 'dronebed.v1';
export const THEME_KEY = 'dronebed.theme';

// Audio engine tuning.
export const AUDIO = {
  voiceGain: 0.16,      // per-voice headroom
  layerGain: 0.5,       // per-layer headroom
  fadeIn: 2.5,          // seconds on Play
  fadeOut: 1.5,         // seconds on Stop
  reverbSeconds: 5,
  reverbDecay: 2.6,
  lookahead: 0.2,       // scheduler window for loop layers
};

// ─────────────────────────────────────────────────────────────
// Melody section: a chord pad and a generative melody line,
// both locked to one tempo and the root note above.
// ─────────────────────────────────────────────────────────────

// Chord shapes in semitones above the chord root.
export const CHORDS = {
  'Open fifth': [0, 7, 12],
  Sus2: [0, 2, 7, 12],
  Major: [0, 4, 7, 12],
  Minor: [0, 3, 7, 12],
  'Major 7': [0, 4, 7, 11],
  'Minor 7': [0, 3, 7, 10],
  'Add 9': [0, 4, 7, 14],
};

// [semitones from root, chord shape]. '*' uses the Chord picked in the pad card.
export const PROGRESSIONS = {
  Hold: [[0, '*']],
  'Rock back and forth': [[0, '*'], [5, '*']],
  'Home and away (I V vi IV)': [[0, 'Major'], [7, 'Major'], [9, 'Minor'], [5, 'Major']],
  'Night drive (i VI III VII)': [[0, 'Minor'], [8, 'Major'], [3, 'Major'], [10, 'Major']],
  'Dreamy (Imaj7 IVmaj7)': [[0, 'Major 7'], [5, 'Major 7']],
  'Sad and warm (i iv)': [[0, 'Minor 7'], [5, 'Minor 7']],
};

// Pad timbres. Each layer: wave, detune in cents, octave offset, level.
// cutoff is the filter at Brightness 1; attack and release are seconds at Softness 1.
export const PAD_SOUNDS = {
  Warm: { layers: [['sawtooth', -12, 0, 0.5], ['sawtooth', 12, 0, 0.5], ['sine', 0, -1, 0.5]], cutoff: 900, q: 1, attack: 2.5, release: 3.5 },
  Glass: { layers: [['triangle', -4, 0, 0.6], ['sine', 4, 1, 0.45], ['sine', 0, 2, 0.12]], cutoff: 5000, q: 0.5, attack: 1.2, release: 4.5 },
  Choir: { layers: [['sawtooth', -7, 0, 0.35], ['sawtooth', 7, 0, 0.35], ['triangle', 0, 1, 0.25]], cutoff: 1300, q: 4, attack: 3.2, release: 3, vibrato: 4.5 },
  Strings: { layers: [['sawtooth', -18, 0, 0.4], ['sawtooth', 0, 0, 0.35], ['sawtooth', 18, 0, 0.4]], cutoff: 2200, q: 0.8, attack: 1.6, release: 2.5, vibrato: 5.5 },
};

// Scales for the melody line, in semitones. 'Chord tones' follows the pad.
export const SCALES = {
  'Major pentatonic': [0, 2, 4, 7, 9],
  'Minor pentatonic': [0, 3, 5, 7, 10],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Lydian: [0, 2, 4, 6, 7, 9, 11],
  'Chord tones': null,
};

// Melody timbres. partials: [ratio, level, wave]. sustain = held notes (flute-like) vs decaying (bell-like).
export const LEAD_SOUNDS = {
  Bell: { partials: [[1, 1, 'sine'], [2.76, 0.22, 'sine'], [5.4, 0.07, 'sine']], attack: 0.005, decay: 3.5 },
  Keys: { partials: [[1, 1, 'sine'], [2, 0.35, 'sine'], [3, 0.12, 'triangle']], attack: 0.01, decay: 1.8 },
  Flute: { partials: [[1, 1, 'triangle'], [2, 0.08, 'sine']], attack: 0.09, decay: 0.5, sustain: true, vibrato: 5 },
  Pluck: { partials: [[1, 1, 'triangle'], [3, 0.15, 'sine'], [5, 0.05, 'sine']], attack: 0.003, decay: 0.7 },
};

const names = o => Object.keys(o);

export const TEMPO_PARAM = { key: 'tempo', label: 'Tempo', min: 30, max: 120, step: 1, fmt: v => Math.round(v) + ' bpm' };

export const PAD_PARAMS = [
  { key: 'sound', label: 'Sound', type: 'choice', options: names(PAD_SOUNDS) },
  { key: 'progression', label: 'Progression', type: 'select', options: names(PROGRESSIONS) },
  { key: 'chord', label: 'Chord', type: 'select', options: names(CHORDS) },
  { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
  { key: 'bars', label: 'Chord length', min: 1, max: 8, step: 1, fmt: v => v + (v === 1 ? ' bar' : ' bars') },
  { key: 'brightness', label: 'Brightness', min: 0.25, max: 4, step: 0.01, log: true, fmt: v => v.toFixed(2) + '×' },
  { more: true, key: 'softness', label: 'Softness', min: 0.2, max: 3, step: 0.01, log: true, fmt: v => v.toFixed(2) + '×' },
  { more: true, key: 'octave', label: 'Register', min: -1, max: 1, step: 1, fmt: v => ['Low', 'Middle', 'High'][v + 1] },
  { more: true, key: 'width', label: 'Width', min: 0, max: 1, step: 0.01, fmt: pct },
];

export const LEAD_PARAMS = [
  { key: 'sound', label: 'Sound', type: 'choice', options: names(LEAD_SOUNDS) },
  { key: 'scale', label: 'Scale', type: 'select', options: names(SCALES) },
  { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, fmt: pct },
  { key: 'density', label: 'Busyness', min: 0.02, max: 1, step: 0.01, fmt: pct },
  { key: 'wander', label: 'Leap size', min: 1, max: 5, step: 1, fmt: v => ['Steps', 'Small leaps', 'Leaps', 'Big leaps', 'Wide'][v - 1] },
  { more: true, key: 'octave', label: 'Register', min: 0, max: 2, step: 1, fmt: v => ['Low', 'Middle', 'High'][v] },
  { more: true, key: 'echo', label: 'Echo', min: 0, max: 0.85, step: 0.01, fmt: pct },
  { more: true, key: 'rest', label: 'Phrase rests', min: 0, max: 1, step: 0.01, fmt: pct },
];

export const MELODY_DEFAULT = {
  tempo: 66,
  pad: { on: true, sound: 'Warm', progression: 'Hold', chord: 'Sus2', volume: 0.45, bars: 4, brightness: 1, softness: 1, octave: 0, width: 0.6 },
  lead: { on: false, sound: 'Bell', scale: 'Major pentatonic', volume: 0.4, density: 0.3, wander: 2, octave: 1, echo: 0.4, rest: 0.4 },
};
